// 친구 코드 사용자가 고를 수 있는 Workers AI 모델과 가격 (100만 토큰당 USD)
// 가격 출처: Cloudflare Workers AI 가격표 (2026-12 확인). 가격이 바뀌면 여기 숫자만 고치면 돼요.
//   in: 입력 / cached: 캐시된 입력(같은 원문을 다시 보낼 때) / out: 출력(생각 토큰 포함)
//   params: 모델에 추가로 보내는 설정 (생각 기능 세기 등)
//   think: 생각 기능 때문에 출력 토큰이 늘어나는 정도 (% 예상 표시용)
// 모델을 빼고 싶으면 줄을 지우고, 넣고 싶으면 같은 형식으로 추가하세요.

export const FRIEND_MODELS = [
  {
    key: "dsflash", label: "DeepSeek V4.1 Flash (추천·빠름)",
    id: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
    in: 0.30, cached: 0.006, out: 1.20, think: 1,
    params: { reasoning_effort: "none", max_completion_tokens: 16000 },
  },
  {
    key: "dsthink", label: "DeepSeek V4.1 Flash 생각 모드 (더 꼼꼼)",
    id: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
    in: 0.30, cached: 0.006, out: 1.20, think: 1.6,
    params: { reasoning_effort: "low", max_completion_tokens: 24000 },
  },
  {
    key: "glm53", label: "GLM-5.3 (최고 품질·비쌈)",
    id: "@cf/zai-org/glm-5.3",
    in: 1.40, cached: 0.26, out: 4.40, think: 1.6,
    params: { reasoning_effort: "low", max_completion_tokens: 24000 },
  },
  {
    key: "gptoss", label: "GPT-OSS 120B (저렴)",
    id: "@cf/openai/gpt-oss-120b",
    in: 0.35, cached: 0.35, out: 0.75, think: 1.3,
    params: { max_tokens: 16000 },
  },
];

export const DEFAULT_MODEL_KEY = "dsflash";

export function findModel(key) {
  return FRIEND_MODELS.find((m) => m.key === key) || FRIEND_MODELS.find((m) => m.key === DEFAULT_MODEL_KEY);
}

// 토큰 수 → USD (캐시된 입력은 싼 가격으로)
export function costUSD(model, inTok, outTok, cachedTok = 0) {
  const fresh = Math.max(0, inTok - cachedTok);
  return (fresh * model.in + cachedTok * model.cached + outTok * model.out) / 1e6;
}

// 압축 1번 예상 비용 (원문 1만 자·한국어·보완 1번 기준: 입력 약 4.6만, 출력 약 1.8만 토큰, 캐시 없이 계산)
export const typicalCostUSD = (model) => costUSD(model, 46000, 18000 * model.think);
