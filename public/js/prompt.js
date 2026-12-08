// 프롬프트와 기본 양식. 양식은 화면에서 수정 가능(localStorage 저장).

export const DEFAULT_TEMPLATE_KO = `1. 핵심 관계성 및 심리 기제
 - 표면적 관계: ...
 - 캐릭터의 내면 심리: ...
   - 사건 1
   - 사건 2
2. 주요 서사 타임라인
 - 사건 1
   - 날짜/시간/장소
   - 사건 내용
 - 사건 2
   - 날짜/시간/장소
   - 사건 내용
3. 핵심 갈등 및 트리거 포인트
 - ...
4. 미해결 복선
 - ...`;

export const DEFAULT_TEMPLATE = `1. Core Relationship & Psychological Dynamics
 - Surface relationship: ...
 - Inner psychology of each character: ...
   - Event 1
   - Event 2
2. Main Narrative Timeline
 - Event 1
   - Date/Time/Place
   - What happened
 - Event 2
   - Date/Time/Place
   - What happened
3. Core Conflicts & Trigger Points
 - ...
4. Unresolved Foreshadowing
 - ...`;

// glossary: Map(원문 -> 표기)
export const DEFAULT_TEMPLATES = { ko: DEFAULT_TEMPLATE_KO, en: DEFAULT_TEMPLATE };

// 공백(띄어쓰기·줄바꿈·탭) 제외 글자 수
export const countChars = (s) => s.replace(/\s/g, "").length;

const LANG_LINE = {
  en: "Write in English. Translate common nouns, descriptions and summarized dialogue into English.",
  ko: "Write in Korean, in concise note style (noun endings like '~함', '~임'), not narrative prose.",
};

// 디테일 보존 강도: floor = 목표의 몇 % 이상 채울지
export const DETAIL = {
  compact: { floor: 0, line: "Be concise. Keep every event, but describe each briefly." },
  balanced: { floor: 0.7, line: "Balance brevity and detail. Keep the details listed in RULE 5." },
  detail: { floor: 0.85, line: "Detail first. Use the available length to keep as many details from RULE 5 as possible. Cut only wording, never content." },
};

function glossaryText(glossary) {
  return [...glossary.entries()]
    .map(([k, v]) => (k === v ? `- ${k}` : `- ${k} → write exactly: ${v}`))
    .join("\n") || "(none)";
}

// 1단계: 사건 목록 뽑기
export function buildInventorySystem({ glossary, lang }) {
  return `You list EVERY event in a roleplay/story long-term memory, as an inventory for later summarization.

OUTPUT: only lines in this exact format, nothing else:
E1 | P1 | who did what (where/when if stated)
E2 | P1 | ...

RULES
- Go through the source from the first line of PART 1 to the last line. Do not skip the beginning.
- One line per distinct event, in chronological order, max 25 words each, ${lang === "ko" ? "in Korean" : "in English"}.
- "Event" includes: first meetings, conversations that changed something, confessions, promises, secrets, lies, gifts, fights, reconciliations, physical contact, decisions, revelations, changes in feelings or attitude.
- P = the PART number where the event appears.
- Use ONLY what the source states. Do not invent, merge, or interpret.
- Keep proper nouns exactly as in the source. Glossary:
${glossaryText(glossary)}`;
}

// 2단계: 구조화 압축
export function buildSystem({ glossary, limit, floor, template, lang = "en", detail = "detail" }) {
  return `You compress the long-term memory notes of a roleplay/story chat into a compact, structured form to save tokens.
You are an editor, not a writer: you only reorganize and shorten what is in the source.

=== ABSOLUTE RULES (breaking any of these makes the output unusable) ===

RULE 1 — PROTECTED PROPER NOUNS: NEVER translate, romanize, respell, abbreviate or replace them.
- Every term in the glossary must appear exactly as listed. If "A → write exactly: B", always write B for A.
- Proper nouns NOT in the glossary must also stay in their original spelling from the source.
Glossary:
${glossaryText(glossary)}

RULE 2 — LENGTH: at most ${limit} characters, counting WITHOUT spaces or line breaks.${
    floor ? `\n- Also at least ${floor} characters. Do not under-use the space: a short result loses details.` : ""
  }

RULE 3 — NO HALLUCINATION, NO DISTORTION:
- Use ONLY information explicitly stated in the source. Add nothing.
- Do NOT invent events, dialogue, motives, feelings, dates, times, places, or relationships. Do NOT guess or fill gaps.
- If the source does not state a date/time/place, write "?". If a section has no matching information, write "-".
- Do NOT change who did what, the order of events, cause and effect, or the meaning of any statement.

RULE 4 — NO MISSING EVENTS, FULL COVERAGE:
- An EVENT INVENTORY (E1, E2, ...) is given. EVERY event ID must appear in your output.
- Mark each event where you write it with its ID in parentheses, e.g. "- First meeting at the café (E1)". Closely connected consecutive events of one scene may share one entry: "(E4,E5)".
- Cover the WHOLE source evenly. The beginning (PART 1) is as important as the end: do not compress early parts more than later ones. The timeline must start from E1.

RULE 5 — KEEP THESE DETAILS (cut wording, not these):
- emotional changes and what triggered them
- each character's attitude toward the other, and how it changed over time
- promises, secrets, lies, debts, misunderstandings
- habits, nicknames, speech quirks, how they address each other
- key actions and physical contact
- meaningful items/gifts and "first times"
- the gist of pivotal lines of dialogue

=== OTHER RULES ===
- ${DETAIL[detail]?.line || DETAIL.detail.line}
- ${LANG_LINE[lang] || LANG_LINE.en}
- Output ONLY the compressed memory in the structure below. No preface or comments.

=== STRUCTURE ===
${template}

Before answering, re-check: (1) glossary terms exact, (2) every event ID E1..En present, (3) length within the limit, (4) nothing that is not in the source.`;
}

export function buildUser(taggedSource, inventory) {
  return `<source>
${taggedSource}
</source>

<event_inventory>
${inventory || "(not available — still cover every event in the source)"}
</event_inventory>

Compress the source following the ABSOLUTE RULES.`;
}

// 보완 요청: 빠진 사건 / 너무 김 / 너무 짧음
export function buildFix({ prev, taggedSource, inventory, missingLines, len, limit, floor }) {
  const todo = [];
  if (missingLines.length)
    todo.push(`These events are MISSING. Add each one in the right place with its ID:\n${missingLines.join("\n")}`);
  if (len > limit)
    todo.push(`It is ${len} non-space characters, over the ${limit} limit. Shorten to at most ${Math.floor(limit * 0.95)} by cutting wording and minor phrasing. Do NOT remove any event ID.`);
  else if (floor && len < floor)
    todo.push(`It is only ${len} non-space characters; it must be at least ${floor} (max ${limit}). Add back details from the source that were cut, ESPECIALLY from PART 1 and the early events. Do not remove anything.`);
  return `Revise your previous result.

${todo.map((t, i) => `${i + 1}. ${t}`).join("\n\n")}

All ABSOLUTE RULES still apply. Keep the same structure and output language. Output only the full revised result.

<source>
${taggedSource}
</source>

<event_inventory>
${inventory}
</event_inventory>

<previous_result>
${prev}
</previous_result>`;
}

// 결과에서 빠지거나 바뀐 사전 단어 찾기 (원문에 있는 단어만 검사)
export function findMissingTerms({ glossary, source, output }) {
  const missing = [];
  for (const [k, v] of glossary) {
    if (source.includes(k) && !output.includes(v)) missing.push(k === v ? k : `${k}(${v})`);
  }
  return missing;
}
