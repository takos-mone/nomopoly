/** レンダラ共通の小物。HTMLエスケープと墨色はここに1つだけ置く */
export const INK = "#1a1a1a";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
