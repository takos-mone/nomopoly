import { describe, expect, it } from 'vitest';
import { createInitialState, gameReducer } from '../src/state/gameReducer';
import { buildDeck, buildDeeds } from '../scripts/print-kit/data';
import { BOARD_MM, DEED_MM, CARD_MM, OVERLAP_MM, boardQuadrants, gridFor, imposeCounts } from '../scripts/print-kit/layout';
import { pageDocument } from '../scripts/print-kit/render/page';
import { TILE_NAME_FONT_MM, boardSheets, overlapGuides, tileUsableWidthMm } from '../scripts/print-kit/render/board';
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

describe('print kit board', () => {
  it('locks the paper size and loads the project fonts', () => {
    const doc = pageDocument('<p>x</p>');
    expect(doc).toContain('@page');
    expect(doc).toContain('210mm');
    expect(doc).toContain('297mm');
    expect(doc).toContain('Zen+Maru+Gothic');
    expect(doc).toContain('Jost');
    expect(doc).not.toContain('Kabel');
  });

  it('emits four board sheets that each carry an overlap guide', () => {
    const sheets = boardSheets();
    expect(sheets.map((s) => s.name)).toEqual([
      'board-1-tl', 'board-2-tr', 'board-3-bl', 'board-4-br',
    ]);
    for (const s of sheets) expect(s.html).toContain('data-overlap');
  });

  it('draws each overlap strip on the shared side with the cut line on its inner edge', () => {
    const quads = boardQuadrants();
    const sheets = boardSheets();
    const expected = [
      { x: [BOARD_MM.sideMm / 2, 'left'], y: [BOARD_MM.sideMm / 2, 'top'] },
      { x: [0, 'right'], y: [BOARD_MM.sideMm / 2, 'top'] },
      { x: [BOARD_MM.sideMm / 2, 'left'], y: [0, 'bottom'] },
      { x: [0, 'right'], y: [0, 'bottom'] },
    ];
    quads.forEach((q, i) => {
      const g = overlapGuides(q);
      expect([g.x.offsetMm, g.x.cutEdge], sheets[i].name).toEqual(expected[i].x);
      expect([g.y.offsetMm, g.y.cutEdge], sheets[i].name).toEqual(expected[i].y);
      // 実際のHTMLにも同じ位置・同じ辺で出ている
      const html = sheets[i].html;
      expect(html).toMatch(new RegExp(`class="overlap v cut-${g.x.cutEdge}" data-overlap="x" style="left:${+g.x.offsetMm.toFixed(3)}mm`));
      expect(html).toMatch(new RegExp(`class="overlap h cut-${g.y.cutEdge}" data-overlap="y" style="top:${+g.y.offsetMm.toFixed(3)}mm`));
      expect(html).toContain('切り落とす');
      expect(html).not.toContain('のりしろ');
    });
  });

  it('prints all forty square names across the four sheets', () => {
    const all = boardSheets().map((s) => s.html).join('');
    for (const square of BOARD) expect(all).toContain(square.name);
  });

  it('sets the logo as type, not as the raster banner', () => {
    const all = boardSheets().map((s) => s.html).join('');
    expect(all).toContain('NOMOPOLY');
    expect(all).not.toContain('banner.png');
  });

  it('keeps every square name inside the tile width', () => {
    // 全角1文字 = フォントサイズ、半角・記号は0.55倍として概算する
    const widthMm = (s: string) =>
      [...s].reduce((w, ch) => w + (/[\x20-\x7e｡-ﾟ]/.test(ch) ? 0.55 : 1) * TILE_NAME_FONT_MM, 0);
    const usable = tileUsableWidthMm();
    for (const square of BOARD) {
      expect(widthMm(square.name), square.name).toBeLessThanOrEqual(usable * 2); // 2行まで許容
    }
  });
});
