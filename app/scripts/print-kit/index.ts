/** 刷る順に全シートを並べる。盤4 → 権利書4 → カード5 → チップ類3 → スコア1 → ルール2 の計19枚 */
import { boardSheets } from "./render/board";
import { cardSheets } from "./render/cards";
import { deedSheets } from "./render/deeds";
import type { Sheet } from "./render/page";
import { partSheets } from "./render/parts";
import { rulebookSheets } from "./render/rulebook";
import { scoreSheet } from "./render/score";

export function allSheets(): Sheet[] {
  return [...boardSheets(), ...deedSheets(), ...cardSheets(), ...partSheets(), scoreSheet(), ...rulebookSheets()];
}
