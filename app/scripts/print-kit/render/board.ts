/**
 * 盤面(390mm角)を A4×4枚に割って描く。
 * 寸法は layout.ts の BOARD_MM / boardQuadrants から取り、ここでは mm の数値を書かない。
 */
import { BOARD, COLOR_GROUP_HEX } from "../../../src/data/board";
import { brand } from "../../../src/brands/nomopoly";
import { squareGridPosition } from "../../../src/logic/layout";
import type { Square } from "../../../src/types";
import { BOARD_MM, OVERLAP_MM, boardQuadrants, type BoardQuadrant } from "../layout";
import { pageDocument, type Sheet } from "./page";

/** 盤の地色(テンプレートの淡緑)。後続タスクもここを見る */
export const BOARD_GROUND = "#cfe3d0";
const INK = "#1a1a1a";
const LOGO_RED = "#c8172a";

export const TILE_NAME_FONT_MM = 2.6;
const TILE_PRICE_FONT_MM = 2.4;
/** 色帯の厚み = マス奥行の18% */
const BAND_RATIO = 0.18;
/** 本文の左右余白(マス幅に対する割合) */
const BODY_PAD_X_RATIO = 0.04;

/** 店名を置ける幅。左右の内側余白を引いた値 */
export function tileUsableWidthMm(): number {
  return BOARD_MM.tileWidthMm * (1 - 2 * BODY_PAD_X_RATIO);
}

const mm = (n: number) => `${+n.toFixed(3)}mm`;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 盤の内側へ向けるための回転角。下辺0、左列+90、上辺180、右列-90 */
function rotationDeg(row: number, col: number): number {
  const last = 10;
  // 角マスは2辺に属して向きが決まらない。4枚とも正立にして同じ向きで読めるようにする
  if ((row === 0 || row === last) && (col === 0 || col === last)) return 0;
  if (row === last) return 0;
  if (col === 0) return 90;
  if (row === 0) return 180;
  return -90;
}

const ICON_MARK: Partial<Record<Square["type"], string>> = {
  chance: "?",
  communityChest: "基",
  tax: "税",
  convenience: "店",
  utility: "車",
};

const CORNER_MARK: Record<string, string> = {
  go: "GO",
  jail: "待機",
  freeParking: "休憩",
  goToJail: "終電",
};

function tileHtml(sq: Square): string {
  const band =
    sq.type === "property"
      ? `<div class="band" style="background:${COLOR_GROUP_HEX[sq.colorGroup]}"></div>`
      : `<div class="band none"></div>`;
  const mark = ICON_MARK[sq.type];
  const icon = mark ? `<div class="ico">${mark}</div>` : "";
  const money = sq.type === "tax" ? sq.amount : "price" in sq ? sq.price : null;
  const price = money === null ? "" : `<div class="price">${money} unit</div>`;
  return `<div class="tile">${band}<div class="body">${icon}<div class="name">${esc(sq.name)}</div>${price}</div></div>`;
}

function cornerHtml(sq: Square): string {
  return `<div class="corner"><div class="big">${CORNER_MARK[sq.type]}</div><div class="cap">${esc(sq.name)}</div></div>`;
}

function isCorner(sq: Square): boolean {
  return ["go", "jail", "freeParking", "goToJail"].includes(sq.type);
}

/** 11トラックの寸法。角・通常マスの順 */
function trackMm(i: number): number {
  return i === 0 || i === 10 ? BOARD_MM.cornerMm : BOARD_MM.tileWidthMm;
}

function cellHtml(sq: Square): string {
  const { row, col } = squareGridPosition(sq.id);
  const deg = rotationDeg(row, col);
  const cellW = trackMm(col);
  const cellH = trackMm(row);
  // 左右の列は回転後に枠へ収まるよう、内側の縦横を入れ替えてから回す
  const swap = deg === 90 || deg === -90;
  const innerW = swap ? cellH : cellW;
  const innerH = swap ? cellW : cellH;
  const inner = isCorner(sq) ? cornerHtml(sq) : tileHtml(sq);
  return (
    `<div class="cell" style="grid-row:${row + 1};grid-column:${col + 1}">` +
    `<div class="inner" style="width:${mm(innerW)};height:${mm(innerH)};` +
    `transform:translate(-50%,-50%) rotate(${deg}deg)">${inner}</div></div>`
  );
}

function boardHtml(): string {
  const tracks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => mm(trackMm(i))).join(" ");
  const cells = BOARD.map(cellHtml).join("");
  const center =
    `<div class="center"><div class="logo">${esc(brand.latin)}</div></div>`;
  return `<div class="board" style="grid-template-columns:${tracks};grid-template-rows:${tracks}">${cells}${center}</div>`;
}

const BOARD_CSS = `
.window { position: relative; overflow: hidden; background: ${BOARD_GROUND}; }
.board { position: absolute; top: 0; left: 0; display: grid;
  width: ${mm(BOARD_MM.sideMm)}; height: ${mm(BOARD_MM.sideMm)}; background: ${BOARD_GROUND}; }
.cell { position: relative; overflow: hidden; }
.cell::after { content: ""; position: absolute; inset: 0; border: 0.25mm solid ${INK}; pointer-events: none; }
.inner { position: absolute; top: 50%; left: 50%; }
.tile { display: flex; flex-direction: column; width: 100%; height: 100%; }
.band { flex: 0 0 ${BAND_RATIO * 100}%; border-bottom: 0.25mm solid ${INK}; }
.band.none { border-bottom: none; }
.body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 6% ${BODY_PAD_X_RATIO * 100}% 4%; text-align: center; }
.name { font-size: ${TILE_NAME_FONT_MM}mm; line-height: 1.15; font-weight: 700; }
.price { font-family: Jost, sans-serif; font-size: ${TILE_PRICE_FONT_MM}mm; font-weight: 700; letter-spacing: .02em; }
.ico { width: 7mm; height: 7mm; border: 0.4mm solid ${INK}; border-radius: 50%; font-size: 4mm; font-weight: 900;
  line-height: 6.2mm; text-align: center; }
.corner { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 3mm; padding: 6%; text-align: center; }
.corner .big { font-family: "Yusei Magic", "Zen Maru Gothic", sans-serif; font-size: 8mm; line-height: 1; font-weight: 700; }
.corner .cap { font-size: ${TILE_NAME_FONT_MM}mm; font-weight: 700; }
.center { grid-row: 2 / 11; grid-column: 2 / 11; position: relative; display: flex; align-items: center;
  justify-content: center; overflow: hidden; }
.logo { transform: rotate(-45deg); background: ${LOGO_RED}; color: #fff; padding: 4mm 24mm;
  border: 0.8mm solid #fff; outline: 0.8mm solid ${LOGO_RED}; font-family: Jost, sans-serif; font-weight: 700;
  letter-spacing: .08em; font-size: 14mm; line-height: 1; }
.overlap { position: absolute; background: repeating-linear-gradient(45deg, rgba(0,0,0,.14) 0 0.6mm, transparent 0.6mm 1.6mm); }
.overlap.v.cut-left { border-left: 0.2mm dashed ${INK}; }
.overlap.v.cut-right { border-right: 0.2mm dashed ${INK}; }
.overlap.h.cut-top { border-top: 0.2mm dashed ${INK}; }
.overlap.h.cut-bottom { border-bottom: 0.2mm dashed ${INK}; }
.overlap span { position: absolute; font-size: 2mm; line-height: 1; font-weight: 700; white-space: nowrap; }
.overlap.v span { writing-mode: vertical-rl; top: 1mm; left: 1.5mm; }
.overlap.h span { left: 1mm; top: 1.5mm; }
.caption { position: absolute; left: 0; font-size: 3mm; font-weight: 700; }
`;

export interface OverlapGuide {
  /** 窓の左(縦帯)または上(横帯)から帯までの距離。帯は窓の端か、隣と共有する側の端に付く */
  offsetMm: number;
  /** 切り取り線を引く辺。帯の内側(残す絵柄との境)でなければならない */
  cutEdge: "left" | "right" | "top" | "bottom";
}

/** 四分円ごとの重ね代の帯。帯は切り落とす側で、切り取り線は帯の内側の辺 */
export function overlapGuides(q: BoardQuadrant): { x: OverlapGuide; y: OverlapGuide } {
  return {
    // 左列は帯が右端(offset=sizeMm)で線は帯の左辺、右列は帯が左端(0)で線は帯の右辺
    x: q.col === 0 ? { offsetMm: q.sizeMm, cutEdge: "left" } : { offsetMm: 0, cutEdge: "right" },
    y: q.row === 0 ? { offsetMm: q.sizeMm, cutEdge: "top" } : { offsetMm: 0, cutEdge: "bottom" },
  };
}

/** 4枚の盤シート。各シートは自分の四分円 + 隣との重ね代(OVERLAP_MM)を見せる */
export function boardSheets(): Sheet[] {
  const names = ["board-1-tl", "board-2-tr", "board-3-bl", "board-4-br"];
  const windowMm = BOARD_MM.sideMm / 2 + OVERLAP_MM;
  const labels = ["左上", "右上", "左下", "右下"];
  return boardQuadrants().map((q, i) => {
    // 右列・下段のシートは重ね代ぶん内側へ窓を広げる
    const originX = q.col === 1 ? q.xMm - OVERLAP_MM : q.xMm;
    const originY = q.row === 1 ? q.yMm - OVERLAP_MM : q.yMm;
    // 重ね代の帯は窓の中の、隣のシートと共有する側に描く
    const g = overlapGuides(q);
    const guides =
      `<div class="overlap v cut-${g.x.cutEdge}" data-overlap="x" style="left:${mm(g.x.offsetMm)};top:0;width:${mm(OVERLAP_MM)};height:${mm(windowMm)}">` +
      `<span>切り落とす</span></div>` +
      `<div class="overlap h cut-${g.y.cutEdge}" data-overlap="y" style="top:${mm(g.y.offsetMm)};left:0;height:${mm(OVERLAP_MM)};width:${mm(windowMm)}">` +
      `<span>切り落とす</span></div>`;
    const body =
      `<div style="position:relative">` +
      `<div class="window" style="width:${mm(windowMm)};height:${mm(windowMm)}">` +
      `<div class="board-shift" style="position:absolute;top:0;left:0;transform:translate(${mm(-originX)},${mm(-originY)})">${boardHtml()}</div>` +
      `${guides}</div>` +
      `<div class="caption" style="top:${mm(windowMm + 3)}">盤 ${i + 1}/4(${labels[i]})</div></div>`;
    return { name: names[i], html: pageDocument(body, BOARD_CSS) };
  });
}
