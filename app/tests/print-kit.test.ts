import { describe, expect, it } from 'vitest';
import { createInitialState, gameReducer } from '../src/state/gameReducer';
import { buildDeck, buildDeeds } from '../scripts/print-kit/data';
import { BOARD_MM, DEED_MM, CARD_MM, OVERLAP_MM, boardQuadrants, gridFor, imposeCounts } from '../scripts/print-kit/layout';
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
    for (const deed of deeds) expect(deed.mortgage).toBe(calcMortgageExemption(deed.price));
  });

  it('prints the repayment the app actually charges (catches drift in the reducer)', () => {
    for (const deed of buildDeeds()) {
      let state = gameReducer(createInitialState(), { type: 'START_GAME', names: ['あき', 'はる'], eliminationThreshold: 200 });
      state = gameReducer(state, { type: 'ROLL_DICE', dice: [2, 2] });
      for (let i = 0; i < 30 && state.notices.length; i++) state = gameReducer(state, { type: 'DISMISS_NOTICE' });
      expect(state.pendingDrink).not.toBeNull();
      state = { ...state, ownership: { ...state.ownership, [deed.squareId]: state.pendingDrink!.playerId } };
      state = gameReducer(state, { type: 'MORTGAGE_FOR_DRINK', squareId: deed.squareId });
      expect(state.mortgages[deed.squareId]).toBeDefined();
      state = { ...state, pendingDrink: null, pendingChoice: null, pendingTrade: null };
      state = gameReducer(state, { type: 'REPAY_MORTGAGE', squareId: deed.squareId });
      expect(state.pendingDrink?.amount, deed.name).toBe(deed.repay);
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
    expect(deeds.find((d) => d.squareId === 12)!.utilityNote).toContain('×2');
  });

  it('keeps every square name from the board unchanged', () => {
    for (const deed of buildDeeds()) expect(deed.name).toBe(BOARD[deed.squareId].name);
  });
});

describe('print kit layout', () => {
  it('makes the eleven tracks add up to the board side exactly', () => {
    const { sideMm, tileWidthMm, cornerMm } = BOARD_MM;
    expect(2 * cornerMm + 9 * tileWidthMm).toBeCloseTo(sideMm, 6);
  });

  it('derives the tile size instead of baking in a rounded one', () => {
    // 31.55 と 53.01 をそのまま定数にすると合計が 389.97 になり、
    // 盤の継ぎ目に 0.03mm のずれが残る
    expect(BOARD_MM.tileWidthMm).not.toBe(31.55);
    expect(BOARD_MM.cornerMm).not.toBe(53.01);
    expect(+BOARD_MM.tileWidthMm.toFixed(2)).toBe(31.55);
    expect(+BOARD_MM.cornerMm.toFixed(2)).toBe(53.01);
  });

  it('splits the board into four quadrants that each fit A4 with an overlap', () => {
    const quads = boardQuadrants();
    expect(quads).toHaveLength(4);
    for (const q of quads) {
      expect(q.sizeMm).toBe(BOARD_MM.sideMm / 2);
      expect(q.sizeMm + OVERLAP_MM).toBeLessThanOrEqual(210 - 2 * 5);
    }
    expect(quads.map((q) => [q.xMm, q.yMm])).toEqual([[0, 0], [195, 0], [0, 195], [195, 195]]);
  });

  it('fits nine deeds and sixteen cards per sheet', () => {
    expect(gridFor(DEED_MM.widthMm, DEED_MM.heightMm)).toEqual({ cols: 3, rows: 3, perSheet: 9 });
    expect(gridFor(CARD_MM.widthMm, CARD_MM.heightMm)).toEqual({ cols: 4, rows: 4, perSheet: 16 });
  });

  it('keeps the short last sheet instead of dropping it', () => {
    expect(imposeCounts(28, 9)).toEqual([9, 9, 9, 1]);
    expect(imposeCounts(70, 16)).toEqual([16, 16, 16, 16, 6]);
    expect(imposeCounts(0, 9)).toEqual([]);
    expect(imposeCounts(9, 9)).toEqual([9]);
  });
});
