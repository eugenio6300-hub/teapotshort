import { deviceId } from "./quota.js";
// 모델 호출. 사용자 키는 브라우저에서 각 회사 서버로 직접 전송된다(우리 서버를 거치지 않음).

export const PROVIDERS = {
  gemini: {
    label: "Google Gemini",
    models: ["gemini-3.1-flash-lite"],
    keyUrl: "https://aistudio.google.com/apikey",
  },
  anthropic: {
    label: "Anthropic Claude",
    models: ["claude-haiku-5-5"],
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  openai: {
    label: "OpenAI",
    models: ["gpt-6-luna"],
    keyUrl: "https://platform.openai.com/api-keys",
  },
};

async function readError(res) {
  let msg = `${res.status} ${res.statusText}`;
  try {
    const j = await res.json();
    msg = j?.error?.message || j?.error || msg;
  } catch {}
  return typeof msg === "string" ? msg : JSON.stringify(msg);
}

async function post(url, headers, body, signal) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const err = new Error(await readError(res));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const callers = {
  async gemini({ key, model, system, user, signal, noTemp }) {
    const j = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: 32768, ...(noTemp ? {} : { temperature: 0.2 }) },
      },
      signal
    );
    return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  },

  async anthropic({ key, model, system, user, signal, noTemp }) {
    const j = await post(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      { model, max_tokens: 16000, ...(noTemp ? {} : { temperature: 0.2 }), system, messages: [{ role: "user", content: user }] },
      signal
    );
    return (j.content || []).map((p) => p.text || "").join("");
  },

  async openai({ key, model, system, user, signal }) {
    const j = await post(
      "https://api.openai.com/v1/chat/completions",
      { authorization: `Bearer ${key}` },
      {
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
      signal
    );
    return j.choices?.[0]?.message?.content || "";
  },

  // 친구 코드: 내 Cloudflare Workers AI (서버 함수 경유)
  async friend({ code, friendModel, jobId, system, user, signal }) {
    const j = await post("/api/summarize", {}, { code, model: friendModel, jobId, device: deviceId(), system, user }, signal);
    if (j.remaining) window.dispatchEvent(new CustomEvent("quota", { detail: j.remaining }));
    return j.text ?? "";
  },
};

const WAITS = [3, 8, 15]; // 다시 시도 전 기다릴 초

// 잠깐 기다리면 풀릴 수 있는 오류인지
function isRetryable(e, provider) {
  if (e.name === "AbortError") return false;
  if (e instanceof TypeError) return true; // Failed to fetch (연결 끊김)
  if ([500, 502, 503, 504, 524, 529].includes(e.status)) return true;
  if (e.status === 429 && provider !== "friend") return true; // 친구 코드 하루 한도는 재시도 안 함
  return /high demand|overloaded|try again later|unavailable/i.test(e.message || "");
}

function sleep(sec, signal) {
  return new Promise((ok, fail) => {
    const t = setTimeout(ok, sec * 1000);
    signal?.addEventListener("abort", () => { clearTimeout(t); fail(new DOMException("aborted", "AbortError")); });
  });
}

function friendlyError(e) {
  if (e instanceof TypeError) {
    e.message = "서버와 연결이 끊겼어요(Failed to fetch). 인터넷 연결을 확인하고, 처리 중에는 화면을 끄거나 다른 앱으로 넘어가지 마세요. 광고 차단기가 있다면 이 사이트에서 꺼 보세요.";
  } else if (/high demand|overloaded/i.test(e.message || "")) {
    e.message = "AI 서버가 붐벼서 여러 번 시도했지만 실패했어요. 잠시 뒤 다시 하거나 다른 모델로 바꿔 보세요.";
  }
  return e;
}

export async function callModel(opts) {
  const fn = callers[opts.provider];
  if (!fn) throw new Error("알 수 없는 방식이에요.");
  for (let i = 0; ; i++) {
    try {
      const out = await fn(opts);
      const text = (typeof out === "string" ? out : JSON.stringify(out ?? "")).trim();
      if (!text) throw new Error("빈 응답이 왔어요. 모델 이름이나 키를 확인해 주세요.");
      return text;
    } catch (e) {
      // 이 모델이 temperature 설정을 안 받으면 빼고 바로 다시 요청 (재시도 횟수에 안 셈)
      if (!opts.noTemp && /temperature/i.test(e.message || "")) {
        opts = { ...opts, noTemp: true };
        i--;
        continue;
      }
      if (i >= WAITS.length || !isRetryable(e, opts.provider)) throw friendlyError(e);
      opts.onRetry?.(i + 1, WAITS.length, WAITS[i]);
      await sleep(WAITS[i], opts.signal);
    }
  }
}
