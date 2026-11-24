/**
 * 紙のゲームの「通貨」にあたる部品。紙幣はなく、免除権チップと累計飲酒量の記録紙で回す。
 * 3枚: [1] チップ・タクシーチケット・状態マーカー [2] プレイヤーのコマ [3] レベルタイル
 */
import { PLAYER_COLORS, PLAYER_EMOJIS } from "../../../src/data/playerColors";
import { CHIP_MM, LEVEL_TILE_MM, MARKER_MM, STANDEE_MM, TAXI_MM, gridFor } from "../layout";
import { pageDocument, type Sheet } from "./page";
import { INK, esc } from "./util";

const PLAYERS = PLAYER_COLORS.length;

/** 額面 → [枚数, 地色, 文字色] */
const CHIPS = [
  { value: 1, count: 40, ground: "#f4efe0", ink: INK },
  { value: 5, count: 24, ground: "#7fb8e6", ink: INK },
  { value: 10, count: 12, ground: "#2f4a8a", ink: "#fff" },
] as const;
const TAXI_COUNT = 12;

/** 持続するカード効果の状態マーカー。置いている間だけ効果中 */
const MARKER_LABELS = ["倍プッシュ", "今夜は無礼講", "今日は休み", "休み中"] as const;

/** Lv.1〜Lv.4 と最大(Lv.5)。各8枚 */
const LEVELS = [
  { key: "1", label: "Lv.1", ground: "#e4f1d8" },
  { key: "2", label: "Lv.2", ground: "#f6f0b8" },
  { key: "3", label: "Lv.3", ground: "#fbd9a6" },
  { key: "4", label: "Lv.4", ground: "#f5aaa0" },
  { key: "max", label: "最大", ground: "#d9a8e6" },
] as const;
const LEVEL_COPIES = 8;

const cut = `0.2mm dashed ${INK}`;

function chipHtml(c: (typeof CHIPS)[number]): string {
  return (
    `<div class="chip" data-chip="${c.value}" style="background:${c.ground};color:${c.ink}">` +
    `<b>${c.value}</b><i>免除権</i></div>`
  );
}

const taxiHtml = () =>
  `<div class="taxi" data-part="taxi"><b>タクシーチケット</b><i>1枚でタクシー待機所から脱出。交渉で渡してもOK</i></div>`;

function markerHtml(label: string, player: number): string {
  return (
    `<div class="marker" data-part="marker" data-label="${esc(label)}" style="border-left-color:${PLAYER_COLORS[player]}">` +
    `<span class="mk-who">${esc(PLAYER_EMOJIS[player])}</span><b>${esc(label)}</b></div>`
  );
}

function standeeHtml(player: number): string {
  const face = `<span class="face"><em>${esc(PLAYER_EMOJIS[player])}</em><small>P${player + 1}</small></span>`;
  return (
    `<div class="standee" data-part="standee" style="background:${PLAYER_COLORS[player]}">` +
    `<div class="half">${face}</div><div class="half flip">${face}</div></div>`
  );
}

const levelHtml = (l: (typeof LEVELS)[number]) =>
  `<div class="level" data-part="level" data-level="${l.key}" style="background:${l.ground}">${esc(l.label)}</div>`;

/** 同寸の小片を、横に cols 個ずつ並べる格子 */
function grid(items: string[], size: { widthMm: number; heightMm: number }): string {
  const { cols } = gridFor(size.widthMm, size.heightMm);
  return (
    `<div class="grid" style="grid-template-columns:repeat(${cols},${size.widthMm}mm);` +
    `grid-auto-rows:${size.heightMm}mm">${items.join("")}</div>`
  );
}

const section = (title: string, body: string) => `<h2>${esc(title)}</h2>${body}`;
const note = (text: string) => `<div class="sheet-note">${esc(text)}</div>`;

const PARTS_CSS = `
h2 { margin: 0 0 1.5mm; font-size: 3.4mm; font-weight: 900; letter-spacing: .08em; }
.grid { display: grid; margin-bottom: 3mm; }
.sheet-note { margin-top: 1.5mm; font-size: 2.4mm; color: #555; }
.chip { width: ${CHIP_MM.widthMm}mm; height: ${CHIP_MM.heightMm}mm; border: ${cut}; border-radius: 50%;
  display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; }
.chip b { font-family: Jost, sans-serif; font-size: 5.6mm; font-weight: 700; }
.chip i { font-style: normal; font-size: 2mm; font-weight: 700; margin-top: .6mm; }
.taxi { width: ${TAXI_MM.widthMm}mm; height: ${TAXI_MM.heightMm}mm; border: ${cut}; background: #fde68a;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.2mm; text-align: center; }
.taxi b { font-family: "Yusei Magic", "Zen Maru Gothic", sans-serif; font-size: 4.2mm; }
.taxi i { font-style: normal; font-size: 2.2mm; }
.marker { width: ${MARKER_MM.widthMm}mm; height: ${MARKER_MM.heightMm}mm; border: ${cut}; border-left-width: 3mm;
  border-left-style: solid; display: flex; align-items: center; gap: 2mm; padding: 0 2mm; }
.marker b { font-size: 3.4mm; font-weight: 900; }
.mk-who { font-size: 4.6mm; }
.standee { width: ${STANDEE_MM.widthMm}mm; height: ${STANDEE_MM.heightMm}mm; border: ${cut}; display: flex; flex-direction: column; }
.half { flex: 1; display: flex; align-items: center; justify-content: center; }
.half:first-child { border-bottom: 0.3mm dotted ${INK}; }
.half.flip { transform: rotate(180deg); }
.face { display: flex; flex-direction: column; align-items: center; gap: 1mm; background: #fff; border-radius: 50%;
  width: 24mm; height: 24mm; justify-content: center; }
.face em { font-style: normal; font-size: 12mm; line-height: 1; }
.face small { font-family: Jost, sans-serif; font-size: 3mm; font-weight: 700; }
.level { width: ${LEVEL_TILE_MM.widthMm}mm; height: ${LEVEL_TILE_MM.heightMm}mm; border: ${cut};
  display: flex; align-items: center; justify-content: center; font-family: Jost, "Zen Maru Gothic", sans-serif;
  font-size: 6mm; font-weight: 700; }
`;

export function partSheets(): Sheet[] {
  const chips = CHIPS.flatMap((c) => Array.from({ length: c.count }, () => chipHtml(c)));
  const taxis = Array.from({ length: TAXI_COUNT }, taxiHtml);
  const markers = MARKER_LABELS.flatMap((label) => Array.from({ length: PLAYERS }, (_, p) => markerHtml(label, p)));
  const standees = Array.from({ length: PLAYERS }, (_, p) => standeeHtml(p));
  const levels = LEVELS.flatMap((l) => Array.from({ length: LEVEL_COPIES }, () => levelHtml(l)));

  const sheet1 =
    section("免除権チップ(額面ごと)", grid(chips, CHIP_MM)) +
    section("タクシーチケット", grid(taxis, TAXI_MM)) +
    section("状態マーカー", grid(markers, MARKER_MM)) +
    note("点線で切る 1/3");
  const sheet2 =
    section("プレイヤーのコマ", grid(standees, STANDEE_MM)) + note("点線で切り、中央の線で山折りにして立てる 2/3");
  const sheet3 = section("レベルタイル", grid(levels, LEVEL_TILE_MM)) + note("点線で切る 3/3");

  return [
    { name: "parts-chips", html: pageDocument(sheet1, PARTS_CSS) },
    { name: "parts-standees", html: pageDocument(sheet2, PARTS_CSS) },
    { name: "parts-levels", html: pageDocument(sheet3, PARTS_CSS) },
  ];
}
