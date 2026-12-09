// 친구 코드 사용자가 고를 수 있는 Workers AI 모델과 가격 (100만 토큰당 USD)
// 가격 출처: Cloudflare Workers AI 가격표 (2026-12 확인). 가격이 바뀌면 여기 숫자만 고치면 돼요.
// 모델을 빼고 싶으면 줄을 지우고, 넣고 싶으면 같은 형식으로 추가하세요.

export const FRIEND_MODELS = [
  { key: "gemma4",   id: "@cf/google/gemma-4-26b-a4b-it",            label: "Gemma 4 26B (추천·저렴)", in: 0.100, out: 0.300 },
  { key: "gptoss",   id: "@cf/openai/gpt-oss-120b",                  label: "GPT-OSS 120B (중간)",     in: 0.350, out: 0.750 },
  { key: "scout",    id: "@cf/meta/llama-4-scout-17b-16e-instruct",  label: "Llama 4 Scout (중간)",    in: 0.270, out: 0.850 },
  { key: "llama70b", id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B (비쌈)",    in: 0.293, out: 2.253 },
];

export const DEFAULT_MODEL_KEY = "gemma4";

export function findModel(key) {
  return FRIEND_MODELS.find((m) => m.key === key) || FRIEND_MODELS.find((m) => m.key === DEFAULT_MODEL_KEY);
}

// 토큰 수 → USD
export function costUSD(model, inTok, outTok) {
  return (inTok * model.in + outTok * model.out) / 1e6;
}

// 압축 1번 예상 비용 (원문 1만 자·한국어·보완 1번 기준: 입력 약 4.6만, 출력 약 1.8만 토큰)
export const typicalCostUSD = (model) => costUSD(model, 46000, 18000);
