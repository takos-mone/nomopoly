/**
 * チャンス45枚 + 共同基金25枚 = 70枚。1枚は 44×68mm(CARD_MM)。
 * 同じカードの複製には copyIndex/copyTotal を隅に刷り、抜けに気づけるようにする。
 */
import { buildDeck, type PrintCard } from "../data";
import { CARD_MM } from "../layout";
import { imposeSheets } from "./impose";
import type { Sheet } from "./page";
import { INK, esc } from "./util";

const PILE_STYLE = {
  chance: { label: "チャンス", band: "#f2c230", ink: INK },
  communityChest: { label: "共同基金", band: "#2f6fc4", ink: "#fff" },
} as const;

function cardHtml(card: PrintCard): string {
  const style = PILE_STYLE[card.pile];
  const copy = card.copyTotal > 1 ? `<div class="copy">${card.copyIndex}/${card.copyTotal}</div>` : "";
  return (
    `<div class="pcard">` +
    `<div class="pile" style="background:${style.band};color:${style.ink}">${style.label}</div>` +
    `<div class="cbody"><div class="cname">${esc(card.name)}</div>` +
    `<div class="cdesc">${esc(card.description)}</div></div>${copy}</div>`
  );
}

const CARD_CSS = `
.pcard { position: relative; width: ${CARD_MM.widthMm}mm; height: ${CARD_MM.heightMm}mm; border: 0.2mm dashed ${INK};
  display: flex; flex-direction: column; overflow: hidden; background: #fff; }
.pile { flex: 0 0 9mm; display: flex; align-items: center; justify-content: center; font-size: 3.6mm;
  font-weight: 900; letter-spacing: .15em; }
.cbody { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4mm;
  padding: 3mm 4mm 6mm; text-align: center; }
.cname { font-family: "Yusei Magic", "Zen Maru Gothic", sans-serif; font-size: 5mm; font-weight: 700; line-height: 1.2; }
.cdesc { font-size: 3.1mm; line-height: 1.55; font-weight: 500; }
.copy { position: absolute; right: 1.5mm; bottom: 1mm; font-family: Jost, sans-serif; font-size: 2mm; color: #777; }
`;

export function cardSheets(): Sheet[] {
  return imposeSheets({
    namePrefix: "cards",
    pieceMm: CARD_MM,
    pieces: [...buildDeck("chance"), ...buildDeck("communityChest")].map(cardHtml),
    css: CARD_CSS,
    caption: "チャンス・共同基金 点線に沿って切る",
  });
}
