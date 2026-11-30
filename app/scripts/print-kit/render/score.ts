/**
 * スコアシート(A4横)。1人あたり cols 列の格子で累計飲酒量を塗りつぶし、脱落ラインまで数える。
 * 先送り(deferredDrinks)は脱落ラインに乗せず後ろへ回す量なので、額を書き取る欄を置く。
 */
import { PLAYER_COLORS, PLAYER_EMOJIS } from "../../../src/data/playerColors";
import { DEFAULT_ELIMINATION_THRESHOLD } from "../../../src/logic/elimination";
import { SCORE_GRID, SHEET_LANDSCAPE_INNER_MM } from "../layout";
import { pageDocument, type Sheet } from "./page";
import { INK, esc } from "./util";

const PLAYERS = PLAYER_COLORS.length;
const BLOCK_COLS = 3;
const BLOCK_ROWS = PLAYERS / BLOCK_COLS;
const { cols: GRID_COLS, cellMm } = SCORE_GRID;
const GRID_ROWS = DEFAULT_ELIMINATION_THRESHOLD / GRID_COLS;
const SCALE_MM = 8;
const CAPTION_MM = 6;

if (!Number.isInteger(BLOCK_ROWS)) throw new Error("プレイヤー数が列数で割り切れない");
if (!Number.isInteger(GRID_ROWS)) throw new Error("脱落ラインが格子の列数で割り切れない");

function gridHtml(): string {
  const rows: string[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    const ticks = Array.from(
      { length: GRID_COLS },
      (_, c) => `<span class="tick${c === GRID_COLS / 2 - 1 ? " mid" : ""}" data-tick></span>`,
    ).join("");
    rows.push(`<div class="srow"><span class="scale">${(r + 1) * GRID_COLS}</span>${ticks}</div>`);
  }
  return `<div class="sgrid">${rows.join("")}</div>`;
}

function playerBlock(p: number): string {
  return (
    `<section class="pblock" data-player-row>` +
    `<header style="background:${PLAYER_COLORS[p]}"><span>${esc(PLAYER_EMOJIS[p])}</span>` +
    `<b>P${p + 1}</b><span class="name">名前</span></header>` +
    `<div class="pbody">${gridHtml()}` +
    `<div class="fields">` +
    `<div class="field" data-field="deferred"><b>先送り</b><small>飲まずに後ろへ回した量。飲んだら格子へ</small><div class="lines"></div></div>` +
    `<div class="field" data-field="exemption"><b>免除権</b><small>持っている枚数(正の字)</small><div class="box"></div></div>` +
    `<div class="line-note">${DEFAULT_ELIMINATION_THRESHOLD}で脱落</div>` +
    `</div></div></section>`
  );
}

const blockW = SHEET_LANDSCAPE_INNER_MM.widthMm / BLOCK_COLS;
const blockH = (SHEET_LANDSCAPE_INNER_MM.heightMm - CAPTION_MM) / BLOCK_ROWS;

const SCORE_CSS = `
.blocks { display: grid; grid-template-columns: repeat(${BLOCK_COLS}, ${blockW}mm); grid-auto-rows: ${blockH}mm; }
.pblock { padding: 0 1.5mm; overflow: hidden; }
.pblock header { display: flex; align-items: center; gap: 2mm; height: 7mm; padding: 0 2mm; color: #fff;
  font-size: 3.6mm; -webkit-text-stroke: 0; }
.pblock header .name { flex: 1; color: ${INK}; background: #fff; height: 5mm; padding-left: 1.5mm; font-size: 2.4mm; line-height: 5mm; }
.pbody { display: flex; gap: 2mm; margin-top: 1mm; }
.sgrid { width: ${SCALE_MM + GRID_COLS * cellMm}mm; flex: none; }
.srow { display: flex; height: ${cellMm}mm; }
.scale { width: ${SCALE_MM}mm; text-align: right; padding-right: 1mm; font-family: Jost, sans-serif; font-size: 2.2mm;
  line-height: ${cellMm}mm; color: #444; }
.tick { width: ${cellMm}mm; height: ${cellMm}mm; border: 0.15mm solid #777; }
.tick.mid { border-right: 0.4mm solid ${INK}; }
.srow:nth-child(5n) .tick { border-bottom: 0.4mm solid ${INK}; }
.srow:last-child .tick { border-bottom: 0.6mm solid #c8172a; }
.fields { flex: 1; display: flex; flex-direction: column; gap: 2mm; min-width: 0; }
.field b { font-size: 3mm; font-weight: 900; }
.field small { display: block; font-size: 2mm; color: #555; line-height: 1.3; }
.lines { height: 22mm; margin-top: 1mm; background: repeating-linear-gradient(#fff 0 6.5mm, #888 6.5mm 6.8mm); }
.box { height: 22mm; margin-top: 1mm; border: 0.2mm solid ${INK}; }
.line-note { font-size: 2.4mm; font-weight: 700; color: #c8172a; }
.sheet-note { margin-top: 1.5mm; font-size: 2.4mm; color: #555; height: ${CAPTION_MM - 1.5}mm; }
`;

export function scoreSheet(): Sheet {
  const blocks = Array.from({ length: PLAYERS }, (_, p) => playerBlock(p)).join("");
  const body =
    `<div class="blocks">${blocks}</div>` +
    `<div class="sheet-note">${esc("スコアシート: 飲んだ量だけ1マスずつ塗る。下の段へ進み、最後の段で脱落")}</div>`;
  return { name: "score", html: pageDocument(body, SCORE_CSS, "landscape") };
}
