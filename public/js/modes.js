// 요약 방식(모드): 양식(한국어/영어) + 전용 지침. 규칙 원문은 요약법칙.txt 참고
import { DEFAULT_TEMPLATE_KO, DEFAULT_TEMPLATE } from "./prompt.js";

export const MODES = {
  general: {
    label: "종합형 (기본: 관계·심리 + 타임라인)",
    templates: { ko: DEFAULT_TEMPLATE_KO, en: DEFAULT_TEMPLATE },
    focus: `KEEP: emotional changes and their triggers; each character's attitude toward the other and how it changed; promises, secrets, lies, debts, misunderstandings; habits, nicknames, speech quirks, forms of address; key actions and physical contact; meaningful items/gifts and "first times"; the gist of pivotal lines.`,
  },

  event: {
    label: "A. 사건 중심 (무슨 일이 일어났나)",
    templates: {
      ko: `1. 인물 관계 요약
 - 인물A ↔ 인물B: 현재 관계 한 줄
2. 사건 타임라인
 - [사건 1] 날짜/시간/장소
   - 관련 인물:
   - 원인 → 행동 → 결과
 - [사건 2] ...
3. 사건 간 연결
 - 사건 N의 결과로 사건 M이 일어남
4. 미해결 사건·복선
 - ...`,
      en: `1. Relationship Summary
 - A ↔ B: current relationship in one line
2. Event Timeline
 - [Event 1] Date/Time/Place
   - People involved:
   - Cause → Action → Result
 - [Event 2] ...
3. Links Between Events
 - Event N led to Event M
4. Unresolved Events & Foreshadowing
 - ...`,
    },
    focus: `MODE: EVENT-CENTERED — "what happened".
KEEP: order of events, cause and effect, who did what, changes each event caused (relationships, location, possessions, secrets revealed).
MAY CUT: background description, atmosphere, emotional narration (keep only emotions that result from an event, briefly).
CAUTION: In "Links Between Events", only connect events whose causal link is stated in the source. Never force a connection.`,
  },

  scene: {
    label: "B. 장면 중심 (어디서, 어떤 분위기였나)",
    templates: {
      ko: `1. 주요 장소
 - 장소명: 특징, 두 사람에게 어떤 의미인 곳인지
2. 장면 기록
 - [장면 1] 장소 / 시간 / 날씨·분위기
   - 등장 인물:
   - 흐름: 시작 → 전개 → 마무리
   - 감각 디테일:
   - 남긴 것:
 - [장면 2] ...
3. 반복되는 장소·소품·습관
 - ...
4. 미해결 복선
 - ...`,
      en: `1. Key Places
 - Place: features, what it means to the characters
2. Scene Log
 - [Scene 1] Place / Time / Weather·Mood
   - Present:
   - Flow: start → development → end
   - Sensory details:
   - What it left: change in relationship or feelings
 - [Scene 2] ...
3. Recurring Places, Props, Habits
 - ...
4. Unresolved Foreshadowing
 - ...`,
    },
    focus: `MODE: SCENE-CENTERED — "where, and in what mood".
KEEP: place, time of day, mood, movement (who went where), meaningful props, sensory details stated in the source (sounds, smells, light, clothing), and what changed by the end of each scene.
MAY CUT: explanations outside scenes, repeated actions within the same scene.
CAUTION: If the source gives no weather/mood/sensory description, write "?" — never invent atmosphere. Several events in one scene may share one scene entry with combined IDs, e.g. (E4,E5).`,
  },

  dialogue: {
    label: "C. 대사 중심 (무엇을 말했나)",
    templates: {
      ko: `1. 말투·호칭 정리
 - 인물A: 반말/존댓말, 말버릇, 자주 쓰는 표현
 - A → B 호칭: / B → A 호칭: (변화가 있으면 "선배 → 이름")
2. 핵심 대사 기록
 - [사건/장면] 화자: 「원문 대사」 → 의미·영향
 - [사건/장면] 화자: 요지: ~라고 함 → 의미·영향
3. 말로 생긴 사실
 - 약속/고백/거짓말/비밀/사과: 누가, 누구에게, 무엇을, 이행 여부
4. 대답하지 않은 질문 / 하지 못한 말
 - ...`,
      en: `1. Speech Style & Forms of Address
 - A: casual/formal speech, verbal habits, frequent expressions
 - A calls B: / B calls A: (if changed, "Senpai → name")
2. Key Lines
 - [Event/Scene] Speaker: 「original line」 → meaning/impact
 - [Event/Scene] Speaker: Gist: said that ~ → meaning/impact
3. Facts Created by Words
 - Promise/confession/lie/secret/apology: who, to whom, what, kept or not
4. Unanswered Questions / Unsaid Words
 - ...`,
    },
    focus: `MODE: DIALOGUE-CENTERED — "what was said".
KEEP: lines that changed the relationship, speech styles and forms of address and how they changed, promises/confessions/lies/secrets and whether they were kept.
MAY CUT: greetings, small talk, contentless exchanges, lines that repeat the same meaning.
CAUTION:
- Inside 「」 write ONLY the exact original line from the source, character for character, in its original language (do NOT translate it, even in English mode). Prefer short lines.
- Anything not copied exactly must be marked "Gist:" (Korean output: "요지:").
- Do not guess hidden meanings. Base "meaning/impact" on reactions shown in the source.
- "Unsaid words" only if the source explicitly shows it (e.g. swallowed words, no answer).`,
  },

  psych: {
    label: "D. 심리 변화 중심 (마음이 어떻게 변했나)",
    templates: {
      ko: `1. 현재 심리 상태 (인물별)
 - 상대에 대한 감정:
 - 신뢰 정도·거리감:
 - 숨기고 있는 것:
2. 감정 변화 단계
 - [단계 1] 계기: (사건) → 이전: ~ → 이후: ~
   - 근거:
 - [단계 2] ...
3. 내면 갈등·모순
 - ...
4. 트리거 포인트
 - ...
5. 변화가 예고된 지점
 - ...`,
      en: `1. Current Psychological State (per character)
 - Feelings toward the other:
 - Trust / distance:
 - Hiding:
2. Stages of Emotional Change
 - [Stage 1] Trigger: (event) → Before: ~ → After: ~
   - Basis:
 - [Stage 2] ...
3. Inner Conflict & Contradictions
 - ...
4. Trigger Points
 - ...
5. Foreshadowed Changes
 - ...`,
    },
    focus: `MODE: PSYCHOLOGICAL-CHANGE-CENTERED — "how feelings changed".
KEEP: each moment a feeling changed, its trigger, the state before and after, and the CURRENT emotional state (the baseline the roleplay must continue from).
MAY CUT: details of events unrelated to emotional change — but every event must still appear at least as one short line with its ID (e.g. inside a stage or as a trigger).
CAUTION:
- Only feelings stated in the source, or clearly shown by actions.
- For feelings read from actions, write the basis: "Basis: action - ~" (Korean: "근거: 행동 - ~").
- No "probably/maybe" guesses, no psychological analysis, no invented traumas or backstory.
- "Foreshadowed changes" only if the source hints at them; otherwise "-".`,
  },

  custom: {
    label: "✏️ 직접 입력 (내 요약 규칙 사용)",
    templates: { ko: DEFAULT_TEMPLATE_KO, en: DEFAULT_TEMPLATE },
    focus: null, // 화면의 "내 요약 규칙" 칸 내용을 사용
  },
};

// 직접 입력한 규칙을 AI 지침으로 감싸기 (필수 규칙 1~4는 항상 우선)
export function customFocus(text) {
  const t = (text || "").trim();
  if (!t) return MODES.general.focus;
  return `MODE: USER-DEFINED. Follow the user's own summary rules below (they may be written in Korean).
If any of them conflicts with ABSOLUTE RULES 1–4, RULES 1–4 win.
<user_rules>
${t}
</user_rules>`;
}
