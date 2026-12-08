// 고유명사 자동 추출 (AI 1회 호출) → 체크박스로 골라 사전에 추가
import { callModel } from "./providers.js";
import { parseGlossary, saveGlossaryText } from "./glossary.js";

const $ = (id) => document.getElementById(id);
const MAX_INPUT = 30000;

const TYPE_LABEL = { person: "인물", place: "장소", group: "단체", term: "용어" };

const SYSTEM = `You extract proper nouns from a Korean roleplay/story text.

Return ONLY a JSON array, no other text. Each item: {"name": "...", "type": "person|place|group|term", "aliases": ["..."]}

RULES
- Extract only names that literally appear in the text. Never invent or guess.
- person: character names. Put nicknames/short forms of the same person that appear in the text into "aliases".
- place: specific named places. group: named organizations, schools, teams. term: invented world-building terms, named items or skills.
- Write each name in its base form without Korean particles (은/는/이/가/을/를/의/에게/한테/아/야/이랑).
- Do NOT include pronouns (그, 그녀, 너), common nouns (사람, 학교, 오늘), titles alone (선배, 형, 씨) or generic words.
- Order by how often they appear, most frequent first.`;

function parseResult(raw) {
  const m = raw.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("AI 응답을 읽지 못했어요. 한 번 더 눌러 주세요.");
  const arr = JSON.parse(m[0]);
  const seen = new Set();
  const out = [];
  for (const it of arr) {
    const names = [it?.name, ...(Array.isArray(it?.aliases) ? it.aliases : [])];
    names.forEach((n, i) => {
      n = String(n || "").trim();
      if (!n || seen.has(n)) return;
      seen.add(n);
      out.push({ name: n, type: it.type, alias: i > 0 ? String(it.name).trim() : "" });
    });
  }
  return out;
}

function render(list) {
  const existing = parseGlossary($("glossary").value);
  const fresh = list.filter((c) => !existing.has(c.name));
  const box = $("candList");
  box.innerHTML = "";
  if (!fresh.length) {
    box.textContent = list.length ? "찾은 고유명사가 모두 이미 사전에 있어요." : "고유명사를 찾지 못했어요.";
    $("candActions").hidden = true;
    return;
  }
  for (const c of fresh) {
    const label = document.createElement("label");
    label.className = "cand";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    cb.value = c.name;
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = TYPE_LABEL[c.type] || "기타";
    label.append(cb, document.createTextNode(c.name), tag);
    if (c.alias) {
      const s = document.createElement("span");
      s.className = "small";
      s.textContent = ` (${c.alias}의 별칭)`;
      label.append(s);
    }
    box.append(label);
  }
  $("candActions").hidden = false;
}

function addChecked() {
  const picked = [...document.querySelectorAll("#candList input:checked")].map((c) => c.value);
  if (!picked.length) return;
  const cur = $("glossary").value.replace(/\s+$/, "");
  $("glossary").value = (cur ? cur + "\n" : "") + picked.join("\n");
  saveGlossaryText($("glossary").value);
  $("candList").textContent = `${picked.length}개를 사전에 추가했어요.`;
  $("candActions").hidden = true;
}

function setAll(v) {
  document.querySelectorAll("#candList input").forEach((c) => (c.checked = v));
}

export function initExtract({ getConn, setStatus }) {
  $("extract").addEventListener("click", async () => {
    const text = $("input").value.trim();
    if (!text) return setStatus("먼저 3번 칸에 장기기억을 붙여넣어 주세요.", true);
    let conn;
    try { conn = getConn(); } catch (e) { return setStatus(e.message, true); }

    $("extract").disabled = true;
    $("candBox").hidden = false;
    $("candActions").hidden = true;
    $("candList").textContent = "고유명사를 찾는 중...";
    try {
      const raw = await callModel({
        ...conn,
        system: SYSTEM,
        user: `<text>\n${text.slice(0, MAX_INPUT)}\n</text>`,
      });
      render(parseResult(raw));
    } catch (e) {
      $("candList").textContent = "오류: " + e.message;
    } finally {
      $("extract").disabled = false;
    }
  });
  $("candAdd").addEventListener("click", addChecked);
  $("candAll").addEventListener("click", () => setAll(true));
  $("candNone").addEventListener("click", () => setAll(false));
}
