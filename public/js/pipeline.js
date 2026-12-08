// 압축 전체 흐름: 구간 나누기 → 사건 목록 → 구조화 → 누락/길이 검사 후 보완
import { callModel } from "./providers.js";
import { buildInventorySystem, buildSystem, buildUser, buildFix, countChars, DETAIL } from "./prompt.js";

const PARTS = 4;
const MAX_FIX = 3;

// 원문을 줄 단위로 비슷한 길이의 구간으로 나눔
export function splitParts(text, n = PARTS) {
  const lines = text.split("\n");
  const size = Math.ceil(text.length / n);
  const parts = [];
  let cur = [], curLen = 0;
  for (const line of lines) {
    cur.push(line);
    curLen += line.length + 1;
    if (curLen >= size && parts.length < n - 1) {
      parts.push(cur.join("\n"));
      cur = []; curLen = 0;
    }
  }
  if (cur.join("").trim()) parts.push(cur.join("\n"));
  return parts.map((p, i) => `[PART ${i + 1}/${parts.length}]\n${p.trim()}`).join("\n\n");
}

// "E3 | P1 | ..." 줄만 골라냄
export function parseInventory(raw) {
  const events = new Map();
  for (const line of raw.split("\n")) {
    const m = line.trim().match(/^E(\d+)\s*\|/);
    if (m) events.set(Number(m[1]), line.trim());
  }
  return events;
}

export function usedIds(text) {
  const ids = new Set();
  for (const m of text.matchAll(/E(\d+)/g)) ids.add(Number(m[1]));
  return ids;
}

// 결과에서 (E3) (E4,E5) 표시 지우기
export function stripIds(text) {
  return text
    .replace(/\s*[(\[]\s*E\d+(?:\s*[,~-]\s*E?\d+)*\s*[)\]]/g, "")
    .replace(/[ \t]+$/gm, "");
}

export async function compress({ conn, text, glossary, limit, template, focus, lang, detail, onStatus, onDraft, signal }) {
  let step = "";
  const say = (m) => { step = m; onStatus(m); };
  const onRetry = (n, max, wait) => onStatus(`${step}\n↻ 연결 문제/서버 붐빔으로 ${wait}초 뒤 다시 시도해요 (${n}/${max})`);
  const call = (system, user) => callModel({ ...conn, system, user, signal, onRetry });
  const tagged = splitParts(text);
  const floor = Math.min(Math.floor(limit * (DETAIL[detail]?.floor || 0)), Math.floor(countChars(text) * 0.85));

  say("1단계: 원문 전체에서 사건 목록을 뽑는 중...");
  const invRaw = await call(buildInventorySystem({ glossary, lang }), `<source>\n${tagged}\n</source>`);
  const events = parseInventory(invRaw);
  const inventory = [...events.values()].join("\n");

  say(`2단계: 사건 ${events.size}개를 빠짐없이 넣어 구조화하는 중...`);
  const system = buildSystem({ glossary, limit, floor, template, focus, lang, detail });
  let result = await call(system, buildUser(tagged, inventory));

  let missing = [], len = 0;
  for (let i = 0; i <= MAX_FIX; i++) {
    const used = usedIds(result);
    missing = [...events.keys()].filter((id) => !used.has(id));
    len = countChars(stripIds(result));
    onDraft(stripIds(result));
    const bad = missing.length || len > limit || (floor && len < floor);
    if (!bad || i === MAX_FIX) break;
    const why = [missing.length && `빠진 사건 ${missing.length}개`, len > limit && "글자 수 초과", floor && len < floor && "너무 짧음"]
      .filter(Boolean).join(", ");
    say(`3단계: 보완하는 중 (${why}) ... ${i + 1}/${MAX_FIX}`);
    result = await call(system, buildFix({
      prev: result, taggedSource: tagged, inventory,
      missingLines: missing.map((id) => events.get(id)), len, limit, floor,
    }));
  }

  return { result: stripIds(result), eventCount: events.size, missing: missing.map((id) => events.get(id)), len, floor };
}
