import { describe, expect, it } from 'vitest';
import { buildDeck, buildDeeds } from '../scripts/print-kit/data';
import { BOARD } from '../src/data/board';
import { calcMortgageExemption, calcPropertyRent } from '../src/logic/rent';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, cardWeight } from '../src/data/cards';

describe('print kit data', () => {
  it('builds one deed per ownable square', () => {
    const deeds = buildDeeds();
    expect(deeds).toHaveLength(28);
    expect(deeds.filter((d) => d.kind === 'property')).toHaveLength(22);
    expect(deeds.filter((d) => d.kind === 'convenience')).toHaveLength(4);
    expect(deeds.filter((d) => d.kind === 'utility')).toHaveLength(2);
  });

  it('derives every rent figure from calcPropertyRent, not from literals', () => {
    for (const deed of buildDeeds().filter((d) => d.kind === 'property')) {
      for (let level = 0; level <= 5; level++) {
        expect(deed.rentSolo![level]).toBe(calcPropertyRent(deed.price, level, false));
        expect(deed.rentMonopoly![level]).toBe(calcPropertyRent(deed.price, level, true));
      }
    }
  });

  it('prints both the mortgage grant and the 10% repayment', () => {
    const deeds = buildDeeds();
    const find = (id: number) => deeds.find((d) => d.squareId === id)!;
    expect(find(1).mortgage).toBe(2);   // 価格4
    expect(find(1).repay).toBe(3);
    expect(find(39).mortgage).toBe(13); // 価格27
    expect(find(39).repay).toBe(15);
    for (const deed of deeds) {
      expect(deed.mortgage).toBe(calcMortgageExemption(deed.price));
      expect(deed.repay).toBe(Math.ceil(deed.mortgage * 1.1));
    }
  });

  it('expands each pile to its weight so the paper odds match the app', () => {
    expect(buildDeck('chance')).toHaveLength(45);
    expect(buildDeck('communityChest')).toHaveLength(25);
    for (const card of CHANCE_CARDS) {
      expect(buildDeck('chance').filter((c) => c.id === card.id)).toHaveLength(cardWeight(card));
    }
    for (const card of COMMUNITY_CHEST_CARDS) {
      expect(buildDeck('communityChest').filter((c) => c.id === card.id)).toHaveLength(cardWeight(card));
    }
  });

  it('carries the convenience ladder and the utility rule', () => {
    const deeds = buildDeeds();
    expect(deeds.find((d) => d.squareId === 5)!.convenienceRent).toEqual([3, 6, 9, 12]);
    expect(deeds.find((d) => d.squareId === 12)!.utilityNote).toContain('サイコロ');
  });

  it('keeps every square name from the board unchanged', () => {
    for (const deed of buildDeeds()) expect(deed.name).toBe(BOARD[deed.squareId].name);
  });
});
