// 친구 코드 검사 + 금액 기준 하루 할당량 (KV 바인딩 USAGE 필요)
//
// FRIEND_CODES 예: 지인코드, 12월코드@2026-12, 1월코드@2027-01
//   - "코드"         : 기간 없이 계속 사용 가능 (지인용)
//   - "코드@YYYY-MM" : 그 달(한국 시간)에만 사용 가능 (구독용). 다음 달 코드를 미리 넣어둬도 됨
//
// 변수(선택, 대시보드에 Text로):
//   DEVICE_BUDGET_KRW = 기기(브라우저) 1대당 하루 할당량, 원 (기본 1000)
//   DAILY_BUDGET_KRW  = 모든 사용자 합쳐 하루 상한, 원 (기본 15000) → 하루 최대 비용
//   KRW_PER_USD       = 환율 (기본 1450)
// 하루는 한국 시간 자정에 초기화. 실제 사용한 토큰만큼 차감.

const MAX_CALLS_PER_JOB = 10; // 압축 1번 안에서 허용하는 AI 호출 수 (보통 2~5)
const START_MIN = 0.05;       // 새 작업을 시작하려면 할당량이 5% 이상 남아 있어야 함 (중간에 끊기지 않게)

const kstNow = () => new Date(Date.now() + 9 * 3600 * 1000);
const today = () => kstNow().toISOString().slice(0, 10);
const thisMonth = () => kstNow().toISOString().slice(0, 7);

export function checkCode(env, code) {
  if (!code) return "invalid";
  let expired = false;
  for (const raw of (env.FRIEND_CODES || "").split(",")) {
    const [c, month] = raw.trim().split("@").map((s) => s?.trim());
    if (!c || c !== code) continue;
    if (!month || month === thisMonth()) return "ok";
    expired = true;
  }
  return expired ? "expired" : "invalid";
}

// 하루 예산 (USD)
export function budgets(env) {
  const rate = Number(env.KRW_PER_USD || 1450);
  return {
    rate,
    device: Number(env.DEVICE_BUDGET_KRW || 1000) / rate,
    total: Number(env.DAILY_BUDGET_KRW || 15000) / rate,
  };
}

const num = async (kv, key) => Number((await kv.get(key)) || 0);
const TTL = { expirationTtl: 172800 };
const keys = (device) => ({ dev: `spent:${today()}:${device}`, tot: `spent:${today()}:all` });

// 남은 비율 (0~1)
export async function remaining(env, device) {
  if (!env.USAGE) return null;
  const b = budgets(env);
  const k = keys(device);
  const [dev, tot] = await Promise.all([num(env.USAGE, k.dev), num(env.USAGE, k.tot)]);
  return {
    device: Math.max(0, 1 - dev / b.device),
    total: Math.max(0, 1 - tot / b.total),
  };
}

// AI 호출 전에 실행. 막아야 하면 오류 문구, 괜찮으면 null
export async function checkQuota(env, device, jobId) {
  if (!env.USAGE) return "운영자 설정이 아직 끝나지 않았어요(USAGE KV 연결 필요).";
  if (!device || !jobId) return "앱을 새로고침한 뒤 다시 시도해 주세요.";
  const kv = env.USAGE;
  const jobKey = `job:${today()}:${jobId}`;
  const calls = await num(kv, jobKey);

  if (calls === 0) {
    // 새 작업: 끝까지 할 만큼 남아 있는지 확인
    const r = await remaining(env, device);
    if (r.total < START_MIN) return "오늘 전체 할당량이 다 찼어요. 내일(한국 시간 자정 이후) 다시 이용해 주세요.";
    if (r.device < START_MIN) return "오늘 이 기기의 할당량을 다 썼어요. 내일 다시 이용해 주세요.";
  } else if (calls >= MAX_CALLS_PER_JOB) {
    return "이 작업에서 AI 호출이 너무 많아요. 새로 시작해 주세요.";
  }
  await kv.put(jobKey, String(calls + 1), TTL);
  return null;
}

// AI 호출 후 실제 비용 차감
export async function spend(env, device, usd) {
  if (!env.USAGE || !(usd > 0)) return;
  const kv = env.USAGE;
  const k = keys(device);
  const [dev, tot] = await Promise.all([num(kv, k.dev), num(kv, k.tot)]);
  await Promise.all([kv.put(k.dev, String(dev + usd), TTL), kv.put(k.tot, String(tot + usd), TTL)]);
}
