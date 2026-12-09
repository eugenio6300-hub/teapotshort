// POST /api/summarize : 친구 코드로 Workers AI 요약
// POST /api/quota     : 오늘 남은 할당량(%)과 모델 목록 조회
//
// 필요한 설정:
//   AI 바인딩, USAGE(KV) 바인딩: wrangler.jsonc
//   비밀 변수(대시보드): FRIEND_CODES  (형식은 src/limits.js 맨 위 설명 참고)
// 선택(대시보드 변수): 할당량 금액 (src/limits.js 맨 위 설명 참고)
// 모델 목록과 가격: src/models.js

import { checkCode, checkQuota, remaining, spend, budgets } from "./limits.js";
import { FRIEND_MODELS, findModel, costUSD, typicalCostUSD } from "./models.js";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const CODE_ERR = {
  invalid: "친구 코드가 올바르지 않아요.",
  expired: "이 코드는 사용 기간이 끝났어요. 이번 달 새 코드를 확인해 주세요.",
};

export async function handleQuota(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "요청 형식이 올바르지 않아요." }, 400); }
  const ok = checkCode(env, body?.code);
  if (ok !== "ok") return json({ error: CODE_ERR[ok] }, 401);
  const b = budgets(env);
  const models = FRIEND_MODELS.map((m) => ({
    key: m.key,
    label: m.label,
    pct: Math.max(1, Math.round((typicalCostUSD(m) / b.device) * 100)), // 압축 1번에 할당량 약 몇 %
  }));
  return json({ remaining: await remaining(env, String(body.device || "")), models });
}

export async function handleSummarize(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "요청 형식이 올바르지 않아요." }, 400);
  }
  const { code, system, user, device, jobId, model: modelKey } = body || {};

  const ok = checkCode(env, code);
  if (ok !== "ok") return json({ error: CODE_ERR[ok] }, 401);
  if (typeof system !== "string" || typeof user !== "string" || !user.trim()) {
    return json({ error: "입력이 비어 있어요." }, 400);
  }
  if (system.length + user.length > 120000) {
    return json({ error: "입력이 너무 길어요." }, 413);
  }
  if (!env.AI) {
    return json({ error: "서버에 Workers AI 바인딩(AI)이 설정되지 않았어요." }, 500);
  }

  const limited = await checkQuota(env, String(device || ""), String(jobId || ""));
  if (limited) return json({ error: limited }, 429);

  const model = findModel(modelKey);
  try {
    const input = {
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.2,
      ...model.params,
    };
    let r;
    try {
      r = await env.AI.run(model.id, input);
    } catch (e) {
      // 이 모델이 temperature 설정을 안 받으면 빼고 다시 요청
      if (!/temperature/i.test(e?.message || "")) throw e;
      delete input.temperature;
      r = await env.AI.run(model.id, input);
    }
    const raw = r?.response ?? r?.choices?.[0]?.message?.content ?? "";
    // 모델에 따라 JSON 답변을 객체로 돌려줄 때가 있어서 항상 글자로 바꿈
    const text = typeof raw === "string" ? raw : JSON.stringify(raw);

    // 실제 사용 토큰으로 비용 계산 (정보가 없으면 글자 수로 넉넉하게 추정)
    const u = r?.usage || {};
    const inTok = u.prompt_tokens ?? u.input_tokens ?? Math.ceil((system.length + user.length) * 0.8);
    const outTok = u.completion_tokens ?? u.output_tokens ?? Math.ceil(text.length * 0.8 * model.think);
    const cachedTok = u.prompt_tokens_details?.cached_tokens ?? u.cached_tokens ?? 0;
    await spend(env, String(device), costUSD(model, inTok, outTok, cachedTok));

    if (!text) return json({ error: "AI가 빈 응답을 돌려줬어요." }, 502);
    return json({ text, remaining: await remaining(env, String(device || "")) });
  } catch (e) {
    return json(
      { error: "AI 호출 실패: " + (e?.message || e) },
      502
    );
  }
}
