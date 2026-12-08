import { DEFAULT_TEMPLATES, buildSystem, buildUser, buildRetry, countChars, findMissingTerms } from "./prompt.js";
import { loadGlossaryText, saveGlossaryText, parseGlossary } from "./glossary.js";
import { PROVIDERS, callModel } from "./providers.js";
import { initExtract } from "./extract.js";

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d = "") => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

const MAX_TRIES = 3;
let abort = null;

function init() {
  // 방식 선택
  const mode = store.get("mc.mode", "own");
  document.querySelector(`input[name=mode][value=${mode}]`).checked = true;
  $("friendCode").value = store.get("mc.code");

  // 제공사 / 모델
  const sel = $("provider");
  sel.innerHTML = Object.entries(PROVIDERS)
    .map(([k, p]) => `<option value="${k}">${p.label}</option>`)
    .join("");
  sel.value = store.get("mc.provider", "gemini");
  sel.addEventListener("change", loadProvider);
  loadProvider();

  // 사전 / 양식 / 목표 글자수
  $("glossary").value = loadGlossaryText();
  const lang = store.get("mc.lang", "en");
  document.querySelector(`input[name=lang][value=${lang}]`).checked = true;
  loadTemplate();
  document.querySelectorAll("input[name=lang]").forEach((r) =>
    r.addEventListener("change", () => { store.set("mc.lang", r.value); loadTemplate(); })
  );
  $("limit").value = store.get("mc.limitNS", "10000");

  $("glossary").addEventListener("input", () => saveGlossaryText($("glossary").value));
  $("template").addEventListener("input", () => store.set(`mc.template.${getLang()}`, $("template").value));
  $("resetTemplate").addEventListener("click", () => {
    $("template").value = DEFAULT_TEMPLATES[getLang()];
    store.set(`mc.template.${getLang()}`, $("template").value);
  });
  $("limit").addEventListener("input", () => store.set("mc.limitNS", $("limit").value));
  $("friendCode").addEventListener("input", () => store.set("mc.code", $("friendCode").value.trim()));
  document.querySelectorAll("input[name=mode]").forEach((r) =>
    r.addEventListener("change", () => { store.set("mc.mode", r.value); renderMode(); })
  );
  $("model").addEventListener("input", () => store.set(`mc.model.${$("provider").value}`, $("model").value));
  $("apiKey").addEventListener("input", () => {
    const p = $("provider").value;
    if ($("saveKey").checked) store.set(`mc.key.${p}`, $("apiKey").value.trim());
  });
  $("saveKey").addEventListener("change", () => {
    const p = $("provider").value;
    if ($("saveKey").checked) store.set(`mc.key.${p}`, $("apiKey").value.trim());
    else store.del(`mc.key.${p}`);
  });

  $("input").addEventListener("input", updateInputCount);
  $("run").addEventListener("click", run);
  $("stop").addEventListener("click", () => abort?.abort());
  $("copy").addEventListener("click", copyOut);
  $("openGuide").addEventListener("click", () => $("guide").showModal());
  $("closeGuide").addEventListener("click", () => $("guide").close());

  renderMode();
  updateInputCount();
  initExtract({ getConn: readSettings, setStatus: status });
}

function getLang() {
  return document.querySelector("input[name=lang]:checked").value;
}

function loadTemplate() {
  const lang = getLang();
  $("template").value = store.get(`mc.template.${lang}`, DEFAULT_TEMPLATES[lang]);
}

function loadProvider() {
  const p = $("provider").value;
  store.set("mc.provider", p);
  $("model").value = store.get(`mc.model.${p}`, PROVIDERS[p].models[0]);
  const saved = store.get(`mc.key.${p}`);
  $("apiKey").value = saved;
  $("saveKey").checked = true;
}

function renderMode() {
  const friend = document.querySelector("input[name=mode]:checked").value === "friend";
  $("friendBox").hidden = !friend;
  $("ownBox").hidden = friend;
}

function updateInputCount() {
  const t = $("input").value;
  $("inCount").textContent = `공백 제외 ${countChars(t).toLocaleString()}자 / 포함 ${t.length.toLocaleString()}자`;
}

function status(msg, isErr = false) {
  const el = $("status");
  el.textContent = msg;
  el.className = isErr ? "err" : "";
}

function readSettings() {
  const friend = document.querySelector("input[name=mode]:checked").value === "friend";
  if (friend) {
    const code = $("friendCode").value.trim();
    if (!code) throw new Error("친구 코드를 입력해 주세요.");
    return { provider: "friend", code };
  }
  const key = $("apiKey").value.trim();
  if (!key) throw new Error("API 키를 입력해 주세요. (키 받는 법 버튼 참고)");
  return { provider: $("provider").value, key, model: $("model").value.trim() };
}

async function run() {
  const text = $("input").value.trim();
  if (!text) return status("압축할 장기기억을 붙여넣어 주세요.", true);

  let conn;
  try { conn = readSettings(); } catch (e) { return status(e.message, true); }

  const limit = Math.max(500, Number($("limit").value) || 10000);
  const glossary = parseGlossary($("glossary").value);
  const system = buildSystem({
    glossary,
    limit,
    template: $("template").value.trim() || DEFAULT_TEMPLATES[getLang()],
    lang: getLang(),
  });

  abort = new AbortController();
  $("run").disabled = true;
  $("stop").hidden = false;
  $("output").value = "";
  $("stats").textContent = "";

  try {
    let result = "";
    for (let i = 1; i <= MAX_TRIES; i++) {
      status(i === 1 ? "압축하는 중..." : `공백 제외 ${countChars(result).toLocaleString()}자 → 목표 초과, 더 압축하는 중... (${i}/${MAX_TRIES})`);
      const user = i === 1 ? buildUser(text) : buildRetry({ prev: result, limit, source: text });
      result = await callModel({ ...conn, system, user, signal: abort.signal });
      $("output").value = result;
      showStats(text, result, limit);
      if (countChars(result) <= limit) break;
    }
    const over = countChars(result) > limit;
    const missing = findMissingTerms({ glossary, source: text, output: result });
    const msgs = [];
    if (over) msgs.push(`${MAX_TRIES}번 시도했지만 공백 제외 ${limit.toLocaleString()}자를 넘었어요. 한 번 더 눌러 주세요.`);
    if (missing.length) msgs.push(`⚠ 결과에서 빠지거나 바뀐 고유명사: ${missing.join(", ")} — 확인해 주세요.`);
    status(msgs.length ? msgs.join("\n") : "완료! (글자 수·고유명사 검사 통과)", msgs.length > 0);
  } catch (e) {
    status(e.name === "AbortError" ? "중지했어요." : "오류: " + e.message, e.name !== "AbortError");
  } finally {
    $("run").disabled = false;
    $("stop").hidden = true;
    abort = null;
  }
}

function showStats(src, out, limit) {
  const a = countChars(src), b = countChars(out);
  const pct = Math.round((1 - b / a) * 100);
  $("stats").textContent = `공백 제외: 원문 ${a.toLocaleString()}자 → 결과 ${b.toLocaleString()}자 (목표 ${limit.toLocaleString()}자 이하, ${pct}% 감소) · 공백 포함 ${out.length.toLocaleString()}자`;
}

async function copyOut() {
  const t = $("output").value;
  if (!t) return;
  try {
    await navigator.clipboard.writeText(t);
    status("복사했어요.");
  } catch {
    $("output").select();
    status("자동 복사가 막혀 있어요. 선택된 텍스트를 직접 복사해 주세요.", true);
  }
}

init();
