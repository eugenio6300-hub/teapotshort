// POST /api/summarize 처리
// 친구 코드가 맞으면 Workers AI(내 무료 한도)로 요약해 준다. 외부 API 키 불필요.
//
// 필요한 설정:
//   AI 바인딩: wrangler.jsonc 에 이미 들어 있음
//   비밀 변수(대시보드): FRIEND_CODES = 코드1,코드2,코드3
// 선택(대시보드 변수):
//   AI_MODEL    = 사용할 Workers AI 모델 ID (기본값 아래 DEFAULT_MODEL)
//   DAILY_LIMIT = 코드 1개당 하루 최대 횟수 (기본 20, KV 바인딩 USAGE 있을 때만 적용)

const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

async function checkDailyLimit(env, code) {
  if (!env.USAGE) return null; // KV 없으면 횟수 제한 생략
  const limit = Number(env.DAILY_LIMIT || 20);
  const day = new Date().toISOString().slice(0, 10);
  const key = `u:${day}:${code}`;
  const used = Number((await env.USAGE.get(key)) || 0);
  if (used >= limit) return `오늘 사용 가능 횟수(${limit}회)를 다 썼어요. 내일 다시 이용해 주세요.`;
  await env.USAGE.put(key, String(used + 1), { expirationTtl: 90000 });
  return null;
}

export async function handleSummarize(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "요청 형식이 올바르지 않아요." }, 400);
  }
  const { code, system, user } = body || {};

  const codes = (env.FRIEND_CODES || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!code || !codes.includes(code)) {
    return json({ error: "친구 코드가 올바르지 않아요." }, 401);
  }
  if (typeof system !== "string" || typeof user !== "string" || !user.trim()) {
    return json({ error: "입력이 비어 있어요." }, 400);
  }
  if (system.length + user.length > 120000) {
    return json({ error: "입력이 너무 길어요." }, 413);
  }
  if (!env.AI) {
    return json({ error: "서버에 Workers AI 바인딩(AI)이 설정되지 않았어요." }, 500);
  }

  const limited = await checkDailyLimit(env, code);
  if (limited) return json({ error: limited }, 429);

  try {
    const r = await env.AI.run(env.AI_MODEL || DEFAULT_MODEL, {
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: 8192,
      temperature: 0.2,
    });
    const raw = r?.response ?? r?.choices?.[0]?.message?.content ?? "";
    // 모델에 따라 JSON 답변을 객체로 돌려줄 때가 있어서 항상 글자로 바꿈
    const text = typeof raw === "string" ? raw : JSON.stringify(raw);
    if (!text) return json({ error: "AI가 빈 응답을 돌려줬어요." }, 502);
    return json({ text });
  } catch (e) {
    return json(
      { error: "AI 호출 실패 (오늘 무료 한도를 다 썼을 수 있어요): " + (e?.message || e) },
      502
    );
  }
}
