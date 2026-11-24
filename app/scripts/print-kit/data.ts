/**
 * 紙版キットのデータ層。
 * 権利書の飲み代はアプリと同じ rent.ts の関数から導出する(手打ちするとバランス調整のたびにずれる)。
 */
import { BOARD, COLOR_GROUP_LABEL } from "../../src/data/board";
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, cardWeight } from "../../src/data/cards";
import type { CardDef } from "../../src/data/cards";
import {
  CONVENIENCE_RENT_BY_COUNT,
  MAX_SHOP_LEVEL,
  calcBuildCost,
  calcMortgageExemption,
  calcPropertyRent,
  calcUtilityRent,
} from "../../src/logic/rent";
import { isOwnable } from "../../src/types";

export interface Deed {
  squareId: number;
  name: string;
  kind: "property" | "convenience" | "utility";
  colorGroup: string | null;
  groupLabel: string | null;
  price: number;
  buildCost: number | null; // property のみ
  mortgage: number;
  repay: number;
  rentSolo: number[] | null; // property のみ、長さ6 (Lv0〜最大)
  rentMonopoly: number[] | null; // property のみ、長さ6
  convenienceRent: number[] | null; // convenience のみ、長さ4
  utilityNote: string | null; // utility のみ
}

export interface PrintCard {
  pile: "chance" | "communityChest";
  id: string;
  name: string;
  description: string;
  copyIndex: number;
  copyTotal: number;
}

/**
 * 抵当の返済率。アプリ側(gameReducer の MORTGAGE_FOR_DRINK)にも同じ 1.1 があるが、
 * ルールファイル保護のため共有できない。ドリフトは tests/print-kit.test.ts が
 * reducer を実際に動かして捕まえる。
 */
const REPAY_RATE = 1.1;

function calcRepay(mortgage: number): number {
  return Math.ceil(mortgage * REPAY_RATE);
}

/** 会社名はBOARD、倍率は calcUtilityRent(2社所有時と1社所有時の比)から取る。出目は1つだけ取る構造なのでサイコロは1個 */
function buildUtilityNote(): string {
  const names = BOARD.filter((sq) => sq.type === "utility").map((sq) => sq.name);
  const multiplier = calcUtilityRent(names.length, 1) / calcUtilityRent(1, 1);
  return `サイコロを1個振り、出た目のunit飲む(${names.join("と")}の${names.length}社とも同じ所有者なら×${multiplier})`;
}

function levels(rentAt: (level: number) => number): number[] {
  return Array.from({ length: MAX_SHOP_LEVEL + 1 }, (_, level) => rentAt(level));
}

export function buildDeeds(): Deed[] {
  return BOARD.filter(isOwnable).map((sq) => {
    const mortgage = calcMortgageExemption(sq.price);
    const base = {
      squareId: sq.id,
      name: sq.name,
      price: sq.price,
      mortgage,
      repay: calcRepay(mortgage),
    };
    if (sq.type === "property") {
      return {
        ...base,
        kind: "property",
        colorGroup: sq.colorGroup,
        groupLabel: COLOR_GROUP_LABEL[sq.colorGroup] ?? null,
        buildCost: calcBuildCost(sq.price),
        rentSolo: levels((l) => calcPropertyRent(sq.price, l, false)),
        rentMonopoly: levels((l) => calcPropertyRent(sq.price, l, true)),
        convenienceRent: null,
        utilityNote: null,
      };
    }
    return {
      ...base,
      kind: sq.type,
      colorGroup: null,
      groupLabel: null,
      buildCost: null,
      rentSolo: null,
      rentMonopoly: null,
      convenienceRent: sq.type === "convenience" ? Object.values(CONVENIENCE_RENT_BY_COUNT) : null,
      utilityNote: sq.type === "utility" ? buildUtilityNote() : null,
    };
  });
}

/** 抽選の重みの数だけ同じカードを並べる(紙の山札でも出現率をアプリと一致させる) */
export function buildDeck(pile: "chance" | "communityChest"): PrintCard[] {
  const defs: CardDef[] = pile === "chance" ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
  return defs.flatMap((card) => {
    const copyTotal = cardWeight(card);
    return Array.from({ length: copyTotal }, (_, i) => ({
      pile,
      id: card.id,
      name: card.name,
      description: card.description,
      copyIndex: i + 1,
      copyTotal,
    }));
  });
}
