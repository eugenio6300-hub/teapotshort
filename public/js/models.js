// 모델 선택: 내 API 키로 회사에서 "지금 쓸 수 있는 모델 목록"을 받아와 드롭다운으로 보여줌
import { PROVIDERS } from "./providers.js";

const $ = (id) => document.getElementById(id);
const CUSTOM = "__custom";
const store = {
  get: (k, d = "") => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

async function getJson(url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    let msg = `${res.status}`;
    try { const j = await res.json(); msg = j?.error?.message || j?.error || msg; } catch {}
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return res.json();
}

// 텍스트 생성이 안 되는 모델(이미지·음성·임베딩 등) 제외
const SKIP = /embed|imagen|veo|tts|image|audio|realtime|transcribe|whisper|dall-e|moderation|search|live|robotics|computer-use|aqa|instruct|codex/i;

const listers = {
  async gemini(key) {
    const out = [];
    let token = "";
    do {
      const j = await getJson(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200${token ? `&pageToken=${token}` : ""}`,
        { "x-goog-api-key": key }
      );
      for (const m of j.models || []) {
        const id = (m.name || "").replace(/^models\//, "");
        if (!id.startsWith("gemini") || SKIP.test(id)) continue;
        if (!(m.supportedGenerationMethods || []).includes("generateContent")) continue;
        out.push({ id, name: m.displayName || id });
      }
      token = j.nextPageToken || "";
    } while (token);
    return out;
  },

  async anthropic(key) {
    const j = await getJson("https://api.anthropic.com/v1/models?limit=100", {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    });
    return (j.data || []).map((m) => ({ id: m.id, name: m.display_name || m.id }));
  },

  async openai(key) {
    const j = await getJson("https://api.openai.com/v1/models", { authorization: `Bearer ${key}` });
    return (j.data || [])
      .map((m) => m.id)
      .filter((id) => /^(gpt-|o\d|chatgpt)/.test(id) && !SKIP.test(id))
      .sort((a, b) => b.localeCompare(a))
      .map((id) => ({ id, name: id }));
  },
};

// 이름에 lite/mini/nano/haiku/luna 가 들어간 싼 모델을 위로
const CHEAP = /lite|mini|nano|haiku|luna|flash/i;
function sortModels(list) {
  return [...list].sort((a, b) => (CHEAP.test(b.id) - CHEAP.test(a.id)) || b.id.localeCompare(a.id));
}

function cached(p) {
  try { return JSON.parse(store.get(`mc.models.${p}`, "null")); } catch { return null; }
}

function render(p) {
  const list = cached(p) || PROVIDERS[p].models.map((id) => ({ id, name: `${id} (기본값)` }));
  const saved = store.get(`mc.model.${p}`, PROVIDERS[p].models[0]);
  const sel = $("modelSelect");
  sel.innerHTML = "";
  for (const m of list) sel.add(new Option(m.name === m.id ? m.id : `${m.name} · ${m.id}`, m.id));
  sel.add(new Option("직접 입력…", CUSTOM));

  const known = list.some((m) => m.id === saved);
  sel.value = known ? saved : CUSTOM;
  $("model").value = known ? "" : saved;
  $("model").hidden = known;
  $("modelNote").textContent = cached(p)
    ? `내 키로 불러온 목록 ${list.length}개 (싼 모델이 위쪽)`
    : "키를 넣고 '목록 불러오기'를 누르면 지금 쓸 수 있는 모델이 나와요.";
}

async function load(p, quiet = false) {
  const key = $("apiKey").value.trim();
  if (!key) { if (!quiet) $("modelNote").textContent = "먼저 API 키를 넣어 주세요."; return; }
  $("loadModels").disabled = true;
  $("modelNote").textContent = "모델 목록을 불러오는 중...";
  try {
    const list = sortModels(await listers[p](key));
    if (!list.length) throw new Error("쓸 수 있는 모델이 없어요.");
    store.set(`mc.models.${p}`, JSON.stringify(list));
    render(p);
  } catch (e) {
    $("modelNote").textContent = "목록을 못 불러왔어요: " + e.message + " (키가 맞는지 확인해 주세요)";
  } finally {
    $("loadModels").disabled = false;
  }
}

// 지금 고른 모델 이름
export function currentModel() {
  const p = $("provider").value;
  const v = $("modelSelect").value;
  return (v === CUSTOM ? $("model").value.trim() : v) || PROVIDERS[p].models[0];
}

// 제공사가 바뀔 때마다 호출
export function showModels() {
  const p = $("provider").value;
  render(p);
  if (!cached(p) && $("apiKey").value.trim()) load(p, true); // 키가 있으면 자동으로 한 번 불러옴
}

export function initModels() {
  const save = () => store.set(`mc.model.${$("provider").value}`, currentModel());
  $("modelSelect").addEventListener("change", () => {
    $("model").hidden = $("modelSelect").value !== CUSTOM;
    if (!$("model").hidden) $("model").focus();
    save();
  });
  $("model").addEventListener("input", save);
  $("loadModels").addEventListener("click", () => load($("provider").value));
}
