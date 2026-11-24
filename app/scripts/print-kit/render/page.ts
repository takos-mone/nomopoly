/** A4 1枚分のHTML文書の共通枠。Task 3〜6のレンダラはすべてここを通す。 */
import { SHEET } from "../layout";

export interface Sheet {
  name: string;
  html: string;
}

/** app/index.html と同じ読み込み。ランナーは document.fonts.ready を待ってからPDF化する */
const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Jost:wght@600;700&family=Yusei+Magic&family=Zen+Maru+Gothic:wght@400;500;700;900&display=swap";

/** 1枚分のHTML文書。@page で用紙を固定し、Webフォントを読み込む */
export function pageDocument(bodyHtml: string, extraCss = ""): string {
  const { widthMm, heightMm, marginMm } = SHEET;
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_HREF}">
<style>
@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  width: ${widthMm}mm;
  height: ${heightMm}mm;
  padding: ${marginMm}mm;
  overflow: hidden;
  position: relative;
  background: #fff;
  color: #15202b;
  font-family: "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
${extraCss}
</style>
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}
