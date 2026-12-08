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
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

const callers = {
  async gemini({ key, model, system, user, signal }) {
    const j = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: 32768, temperature: 0.2 },
      },
      signal
    );
    return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  },

  async anthropic({ key, model, system, user, signal }) {
    const j = await post(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      { model, max_tokens: 16000, temperature: 0.2, system, messages: [{ role: "user", content: user }] },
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
  async friend({ code, system, user, signal }) {
    const j = await post("/api/summarize", {}, { code, system, user }, signal);
    return j.text ?? "";
  },
};

export async function callModel(opts) {
  const fn = callers[opts.provider];
  if (!fn) throw new Error("알 수 없는 방식이에요.");
  const out = await fn(opts);
  const text = (typeof out === "string" ? out : JSON.stringify(out ?? "")).trim();
  if (!text) throw new Error("빈 응답이 왔어요. 모델 이름이나 키를 확인해 주세요.");
  return text;
}
