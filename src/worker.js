// Worker 입구: /api/summarize 는 서버에서 처리, 나머지는 public 폴더의 정적 파일
import { handleSummarize, handleQuota } from "./summarize.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/quota") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
      return handleQuota(request, env);
    }
    if (url.pathname === "/api/summarize") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
      return handleSummarize(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
