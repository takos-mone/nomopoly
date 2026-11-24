/** 同じ寸法の小片(権利書・カード)をA4へ敷き詰める。割り付けは layout.ts の gridFor / imposeCounts に任せる */
import { gridFor, imposeCounts } from "../layout";
import { pageDocument, type Sheet } from "./page";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const INK = "#1a1a1a";

export interface ImposeSpec {
  /** シート名の接頭辞。"deeds" なら deeds-1, deeds-2 ... */
  namePrefix: string;
  pieceMm: { widthMm: number; heightMm: number };
  /** 小片1つぶんのHTML。切り取り線は小片自身の縁の内側に引く */
  pieces: string[];
  css: string;
  caption: string;
}

export function imposeSheets(spec: ImposeSpec): Sheet[] {
  const { widthMm, heightMm } = spec.pieceMm;
  const { cols, perSheet } = gridFor(widthMm, heightMm);
  const counts = imposeCounts(spec.pieces.length, perSheet);
  const total = counts.length;
  let at = 0;
  return counts.map((n, i) => {
    const body = spec.pieces.slice(at, at + n).join("");
    at += n;
    const html =
      `<div class="grid" style="display:grid;grid-template-columns:repeat(${cols},${widthMm}mm);` +
      `grid-auto-rows:${heightMm}mm">${body}</div>` +
      `<div class="sheet-note">${esc(spec.caption)} ${i + 1}/${total}</div>`;
    const css = `${spec.css}
.sheet-note { position: absolute; right: 5mm; bottom: 1.5mm; font-size: 2.4mm; color: #555; }`;
    return { name: `${spec.namePrefix}-${i + 1}`, html: pageDocument(html, css) };
  });
}
