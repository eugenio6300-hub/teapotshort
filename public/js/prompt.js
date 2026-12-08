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

export function buildSystem({ glossary, limit, template, lang = "en" }) {
  const terms = [...glossary.entries()]
    .map(([k, v]) => (k === v ? `- ${k}` : `- ${k} → write exactly: ${v}`))
    .join("\n");

  return `You compress the long-term memory notes of a roleplay/story chat into a compact, structured form to save tokens.
You are an editor, not a writer: you only reorganize and shorten what is in the source.

=== ABSOLUTE RULES (breaking any of these makes the output unusable) ===

RULE 1 — PROTECTED PROPER NOUNS: NEVER translate, romanize, respell, abbreviate or replace them.
- Every term in the glossary below must appear exactly as listed, character for character.
- If a term is listed as "A → write exactly: B", always write B wherever A appears.
- Names of people, places, organizations, items and invented terms NOT in the glossary must also stay in their original spelling from the source.
Glossary:
${terms || "(none)"}

RULE 2 — LENGTH: The output must be at most ${limit} characters, counting WITHOUT spaces or line breaks.
- If space is short, drop minor details and wording first. Never drop proper nouns, key events, or unresolved threads.

RULE 3 — NO HALLUCINATION, NO DISTORTION:
- Use ONLY information explicitly stated in the source. Add nothing.
- Do NOT invent events, dialogue, motives, feelings, dates, times, places, or relationships.
- Do NOT guess, interpret, or "fill in" gaps. If the source does not state a date/time/place, write "?" instead of making one up.
- Do NOT change who did what, the order of events, cause and effect, or the meaning of any statement.
- Do NOT merge separate events into one, and do NOT split one event into several.
- If a section of the structure has no matching information in the source, write "-" for it. Never create content to fill it.

=== OTHER RULES ===
- ${LANG_LINE[lang] || LANG_LINE.en}
- Output ONLY the compressed memory in the structure below. No preface, notes, or comments.
- Remove filler, adverbs, repetition and restatements. Keep facts, causality, emotional shifts, dates/times/places and unresolved threads.

=== STRUCTURE ===
${template}

Before answering, re-check: (1) every glossary term exact, (2) under ${limit} non-space characters, (3) nothing that is not in the source.`;
}

export function buildUser(text) {
  return `Compress the following long-term memory. Follow the ABSOLUTE RULES.\n\n<source>\n${text}\n</source>`;
}

export function buildRetry({ prev, limit, source }) {
  return `Your previous result has ${countChars(prev)} non-space characters, over the ${limit} limit.
Shorten it to at most ${Math.floor(limit * 0.95)} non-space characters by cutting minor details and wording.
All ABSOLUTE RULES still apply: keep every glossary term exact, add nothing that is not in the source, keep the same structure and output language. Output only the result.

<source>
${source}
</source>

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
