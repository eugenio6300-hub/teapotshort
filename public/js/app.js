import { countChars, findMissingTerms } from "./prompt.js";
import { compress } from "./pipeline.js";
import { MODES, customFocus } from "./modes.js";
import { initQuota, newJobId } from "./quota.js";
import { loadGlossaryText, saveGlossaryText, parseGlossary } from "./glossary.js";
import { PROVIDERS } from "./providers.js";
import { initModels, showModels, currentModel } from "./models.js";
import { initExtract } from "./extract.js";

const $ = (id) => document.getElementById(id);
const store = {
  get: (k, d = "") => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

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
  initModels();
  loadProvider();

  // 사전 / 양식 / 목표 글자수
  $("glossary").value = loadGlossaryText();
  $("mode").innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}">${m.label}</option>`).join("");
  $("mode").value = MODES[store.get("mc.sumMode")] ? store.get("mc.sumMode") : "general";
  $("mode").addEventListener("change", () => { store.set("mc.sumMode", $("mode").value); loadTemplate(); renderCustom(); });
  $("customRules").value = store.get("mc.customRules");
  $("customRules").addEventListener("input", () => store.set("mc.customRules", $("customRules").value));
  renderCustom();
  $("detail").value = store.get("mc.detail", "detail");
  $("detail").addEventListener("change", () => store.set("mc.detail", $("detail").value));
  const lang = store.get("mc.lang", "en");
  document.querySelector(`input[name=lang][value=${lang}]`).checked = true;
  loadTemplate();
  document.querySelectorAll("input[name=lang]").forEach((r) =>
    r.addEventListener("change", () => { store.set("mc.lang", r.value); loadTemplate(); })
  );
  $("limit").value = store.get("mc.limitNS", "10000");

  $("glossary").addEventListener("input", () => saveGlossaryText($("glossary").value));
  $("template").addEventListener("input", () => store.set(tplKey(), $("template").value));
  $("resetTemplate").addEventListener("click", () => {
    $("template").value = defaultTemplate();
    store.set(tplKey(), $("template").value);
  });
  $("limit").addEventListener("input", () => store.set("mc.limitNS", $("limit").value));
  $("friendCode").addEventListener("input", () => store.set("mc.code", $("friendCode").value.trim()));
  document.querySelectorAll("input[name=mode]").forEach((r) =>
    r.addEventListener("change", () => { store.set("mc.mode", r.value); renderMode(); })
  );
  $("apiKey").addEventListener("input", () => {
    const p = $("provider").value;
    if ($("saveKey").checked) store.set(`mc.key.${p}`, $("apiKey").value.trim());
  });
  $("apiKey").addEventListener("change", showModels); // 키를 붙여넣고 나오면 목록 자동 불러오기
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
  initExtract({ getConn: () => ({ ...readSettings(), jobId: newJobId() }), setStatus: status });
  initQuota();
}

function getLang() {
  return document.querySelector("input[name=lang]:checked").value;
}

// 양식은 "요약 방식 + 언어"마다 따로 저장
function tplKey() {
  const m = $("mode").value;
  return m === "general" ? `mc.template.${getLang()}` : `mc.template.${m}.${getLang()}`;
}

function defaultTemplate() {
  return MODES[$("mode").value].templates[getLang()];
}

// "직접 입력" 방식일 때만 규칙 입력 칸 보이기
function renderCustom() {
  $("customBox").hidden = $("mode").value !== "custom";
}

function loadTemplate() {
  $("template").value = store.get(tplKey(), defaultTemplate());
}

function loadProvider() {
  const p = $("provider").value;
  store.set("mc.provider", p);
  const saved = store.get(`mc.key.${p}`);
  $("apiKey").value = saved;
  $("saveKey").checked = true;
  showModels();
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
    return { provider: "friend", code, friendModel: $("friendModel").value };
  }
  const key = $("apiKey").value.trim();
  if (!key) throw new Error("API 키를 입력해 주세요. (키 받는 법 버튼 참고)");
  return { provider: $("provider").value, key, model: currentModel() };
}

async function run() {
  const text = $("input").value.trim();
  if (!text) return status("압축할 장기기억을 붙여넣어 주세요.", true);

  let conn;
  try { conn = { ...readSettings(), jobId: newJobId() }; } catch (e) { return status(e.message, true); }

  const limit = Math.max(500, Number($("limit").value) || 10000);
  const glossary = parseGlossary($("glossary").value);

  abort = new AbortController();
  const lock = await keepScreenOn();
  $("run").disabled = true;
  $("stop").hidden = false;
  $("output").value = "";
  $("stats").textContent = "";

  try {
    const r = await compress({
      conn, text, glossary, limit,
      template: $("template").value.trim() || defaultTemplate(),
      focus: $("mode").value === "custom" ? customFocus($("customRules").value) : MODES[$("mode").value].focus,
      lang: getLang(),
      detail: $("detail").value,
      signal: abort.signal,
      onStatus: (m) => status(m),
      onDraft: (d) => { $("output").value = d; showStats(text, d, limit); },
    });
    $("output").value = r.result;
    showStats(text, r.result, limit);

    const msgs = [];
    if (r.len > limit) msgs.push(`⚠ 공백 제외 ${limit.toLocaleString()}자를 넘었어요. 한 번 더 눌러 주세요.`);
    if (r.missing.length) msgs.push(`⚠ 결과에 넣지 못한 사건 ${r.missing.length}개:\n${r.missing.join("\n")}`);
    if (r.floor && r.len < r.floor) msgs.push(`ℹ 목표보다 짧아요(${r.len.toLocaleString()}자). 디테일이 부족하면 한 번 더 눌러 보세요.`);
    const terms = findMissingTerms({ glossary, source: text, output: r.result });
    if (terms.length) msgs.push(`⚠ 빠지거나 바뀐 고유명사: ${terms.join(", ")}`);
    status(msgs.length ? msgs.join("\n") : `완료! 사건 ${r.eventCount}개 모두 포함 · 글자 수·고유명사 검사 통과`, msgs.some((m) => m.startsWith("⚠")));
  } catch (e) {
    status(e.name === "AbortError" ? "중지했어요." : "오류: " + e.message, e.name !== "AbortError");
  } finally {
    $("run").disabled = false;
    $("stop").hidden = true;
    abort = null;
    lock?.release().catch(() => {});
  }
}

// 처리 중 폰 화면이 꺼져 연결이 끊기지 않게 (지원하는 브라우저만)
async function keepScreenOn() {
  try { return await navigator.wakeLock?.request("screen"); } catch { return null; }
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
