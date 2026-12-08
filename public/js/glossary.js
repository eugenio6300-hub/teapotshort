// 고유명사 사전. 한 줄에 하나: "이름" (그대로 유지) 또는 "이름=English" (지정 표기 사용)

const KEY = "mc.glossary";

export function loadGlossaryText() {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

export function saveGlossaryText(text) {
  try {
    localStorage.setItem(KEY, text);
  } catch {}
}

export function parseGlossary(text) {
  const map = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf("=");
    if (i === -1) map.set(line, line);
    else {
      const k = line.slice(0, i).trim();
      const v = line.slice(i + 1).trim();
      if (k) map.set(k, v || k);
    }
  }
  return map;
}
