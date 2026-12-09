// 친구 코드: 기기 ID, 작업(압축 1번) ID, 오늘 남은 횟수 표시
const $ = (id) => document.getElementById(id);

const rand = () =>
  crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

// 이 브라우저를 구분하는 ID (기기별 하루 횟수용)
export function deviceId() {
  try {
    let id = localStorage.getItem("mc.device");
    if (!id) { id = rand(); localStorage.setItem("mc.device", id); }
    return id;
  } catch {
    return "nostorage";
  }
}

// 압축 1번(또는 고유명사 추출 1번)마다 새로 만듦 → 서버는 이걸로 1회만 셈
export const newJobId = rand;

const pct = (x) => Math.floor(x * 100);

export function showRemaining(r) {
  const el = $("quotaNote");
  if (!el) return;
  if (!r) { el.textContent = ""; return; }
  const left = Math.min(r.device, r.total);
  el.textContent = `오늘 남은 할당량: ${pct(r.device)}%` + (r.total < r.device ? ` (전체 할당량이 ${pct(r.total)}%밖에 안 남았어요)` : "");
  el.className = left < 0.05 ? "note err" : "note";
}

// 서버가 준 모델 목록으로 드롭다운 채우기
function showModels(models) {
  const sel = $("friendModel");
  if (!models?.length) return;
  const saved = localStorage.getItem("mc.friendModel");
  sel.innerHTML = "";
  for (const m of models) sel.add(new Option(`${m.label} · 압축 1번에 약 ${m.pct}%`, m.key));
  if (models.some((m) => m.key === saved)) sel.value = saved;
  $("friendModelRow").hidden = false;
}

let timer = null;
async function refresh() {
  const code = $("friendCode").value.trim();
  const el = $("quotaNote");
  if (!code) { el.textContent = ""; return; }
  try {
    const res = await fetch("/api/quota", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, device: deviceId() }),
    });
    const j = await res.json();
    if (!res.ok) { el.textContent = j.error || "코드를 확인하지 못했어요."; el.className = "note err"; return; }
    showRemaining(j.remaining);
    showModels(j.models);
  } catch {
    el.textContent = "";
  }
}

export function initQuota() {
  $("friendModel").addEventListener("change", () => {
    try { localStorage.setItem("mc.friendModel", $("friendModel").value); } catch {}
  });
  $("friendCode").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(refresh, 600); });
  document.querySelectorAll("input[name=mode]").forEach((r) => r.addEventListener("change", refresh));
  window.addEventListener("quota", (e) => showRemaining(e.detail));
  refresh();
}
