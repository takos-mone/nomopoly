/**
 * 権利書28枚。1枚は 56×86mm(DEED_MM)、片面印刷、折らない。
 * 抵当に入れたらカードを裏返す。飲み代の各段は data-rent="solo-<級>" / "monopoly-<級>" を持つ。
 */
import { COLOR_GROUP_HEX } from "../../../src/data/board";
import { buildDeeds, type Deed } from "../data";
import { DEED_MM } from "../layout";
import { imposeSheets } from "./impose";
import type { Sheet } from "./page";
import { INK, esc } from "./util";

const MONOPOLY_MARK = "#c8172a";
const NEUTRAL_BAND = "#d8d8d8";
const TIER_LABELS = ["土地のみ", "Lv1", "Lv2", "Lv3", "Lv4", "Lv5"];

function rentRows(deed: Deed): string {
  return TIER_LABELS.map(
    (label, level) =>
      `<tr><th>${label}</th>` +
      `<td data-rent="solo-${level}">${deed.rentSolo![level]}</td>` +
      `<td class="mono" data-rent="monopoly-${level}">${deed.rentMonopoly![level]}</td></tr>`,
  ).join("");
}

function propertyBody(deed: Deed): string {
  return (
    `<div class="rent-title">飲み代 <span>(unit)</span></div>` +
    `<table class="rent"><thead><tr><th></th><th>単独</th><th class="mono">独占 ×1.5</th></tr></thead>` +
    `<tbody>${rentRows(deed)}</tbody></table>` +
    `<div class="line"><span>改装費 <b>${deed.buildCost}</b></span><span class="unit">1段ごと</span></div>`
  );
}

function convenienceBody(deed: Deed): string {
  const rows = deed.convenienceRent!
    .map((rent, i) => `<tr><th>${i + 1}軒</th><td data-rent="convenience-${i + 1}">${rent}</td></tr>`)
    .join("");
  return (
    `<div class="rent-title">飲み代 <span>(unit)・持っている軒数</span></div>` +
    `<table class="rent wide"><tbody>${rows}</tbody></table>`
  );
}

function utilityBody(deed: Deed): string {
  return `<div class="note">${esc(deed.utilityNote!)}</div>`;
}

/** 権利書1枚ぶんのHTML。飲み代の各段は data-rent="solo-<級>" / "monopoly-<級>" を持つ */
export function deedCardHtml(deed: Deed): string {
  const color = deed.colorGroup ? COLOR_GROUP_HEX[deed.colorGroup] : NEUTRAL_BAND;
  const body =
    deed.kind === "property" ? propertyBody(deed) : deed.kind === "convenience" ? convenienceBody(deed) : utilityBody(deed);
  const group = deed.groupLabel ?? (deed.kind === "convenience" ? "コンビニ" : "ユーティリティ");
  return (
    `<div class="deed">` +
    `<div class="head" style="background:${color}"><div class="group">${esc(group)}</div>` +
    `<div class="title">${esc(deed.name)}</div></div>` +
    `<div class="main">${body}</div>` +
    `<div class="foot">` +
    `<div class="line"><span>購入 <b>${deed.price}</b></span></div>` +
    `<div class="line sub"><span>抵当 <b>${deed.mortgage}</b></span><span>返済 <b>${deed.repay}</b></span></div>` +
    `<div class="hint">抵当に入れたらカードを裏返す</div>` +
    `</div></div>`
  );
}

const DEED_CSS = `
.deed { width: ${DEED_MM.widthMm}mm; height: ${DEED_MM.heightMm}mm; border: 0.2mm dashed ${INK}; display: flex;
  flex-direction: column; background: #fff; overflow: hidden; }
.head { flex: 0 0 15mm; border-bottom: 0.25mm solid ${INK}; display: flex; flex-direction: column;
  align-items: center; justify-content: center; text-align: center; padding: 0 2mm; }
.head .group { font-size: 2.2mm; font-weight: 700; }
.head .title { font-size: 4.2mm; font-weight: 900; line-height: 1.15; }
.main { flex: 1; padding: 1.5mm 3mm 0; }
.rent-title { font-size: 2.4mm; font-weight: 700; text-align: center; margin-bottom: 0.6mm; }
.rent-title span { font-weight: 500; font-size: 2mm; }
table.rent { width: 100%; border-collapse: collapse; font-size: 2.8mm; }
table.rent th { font-weight: 500; font-size: 2.3mm; text-align: left; padding: 0.3mm 0; }
table.rent thead th { text-align: right; font-weight: 700; }
table.rent td { text-align: right; font-family: Jost, sans-serif; font-weight: 700; font-size: 3.2mm; }
table.rent tr + tr > * { border-top: 0.15mm solid #bbb; }
.mono { color: ${MONOPOLY_MARK}; }
table.rent.wide td { font-size: 4mm; padding: 1.1mm 0; }
table.rent.wide th { font-size: 3mm; }
.note { font-size: 3mm; line-height: 1.5; padding-top: 3mm; }
.line { display: flex; justify-content: space-between; align-items: baseline; font-size: 2.6mm; font-weight: 700;
  margin-top: 0.8mm; }
.line b { margin-left: 1mm; }
.line .unit { font-weight: 500; font-size: 2mm; }
.line b { font-family: Jost, sans-serif; font-size: 3.4mm; }
.foot { padding: 0 3mm 2mm; border-top: 0.25mm solid ${INK}; }
.hint { font-size: 1.9mm; color: #555; text-align: right; margin-top: 0.6mm; }
`;

export function deedSheets(): Sheet[] {
  return imposeSheets({
    namePrefix: "deeds",
    pieceMm: DEED_MM,
    pieces: buildDeeds().map(deedCardHtml),
    css: DEED_CSS,
    caption: "権利書 点線に沿って切る",
  });
}
