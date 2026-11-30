import { describe, expect, it } from 'vitest';
import { createInitialState, gameReducer } from '../src/state/gameReducer';
import { buildDeck, buildDeeds } from '../scripts/print-kit/data';
import { BOARD_MM, DEED_MM, CARD_MM, OVERLAP_MM, boardQuadrants, gridFor, imposeCounts } from '../scripts/print-kit/layout';
import { pageDocument } from '../scripts/print-kit/render/page';
import { TILE_NAME_FONT_MM, boardSheets, overlapGuides, tileUsableWidthMm } from '../scripts/print-kit/render/board';
import { deedCardHtml, deedSheets } from '../scripts/print-kit/render/deeds';
import { cardSheets } from '../scripts/print-kit/render/cards';
import { partSheets } from '../scripts/print-kit/render/parts';
import { scoreSheet } from '../scripts/print-kit/render/score';
import { DEFAULT_ELIMINATION_THRESHOLD } from '../src/logic/elimination';
import { BOARD } from '../src/data/board';
import { calcMortgageExemption, calcPropertyRent } from '../src/logic/rent';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, cardWeight } from '../src/data/cards';
import { rulebookSheets } from '../scripts/print-kit/render/rulebook';
import { MissingAssetError, requireAsset } from '../scripts/print-kit/assets';
import { allSheets } from '../scripts/print-kit';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

describe('print kit deeds and cards', () => {
  it('lays the twenty-eight deeds over four sheets', () => {
    expect(deedSheets()).toHaveLength(4);
  });

  // HTML全体への toContain では「4」のような数字が盤のどこにでも当たり、何も検証できない。
  // 1枚ぶんを取り出して、6段が順番どおり並んでいることを確かめる。
  it('prints the six rent tiers in order, in both columns, on each deed', () => {
    const read = (card: string, col: 'solo' | 'monopoly') =>
      [...card.matchAll(new RegExp(`data-rent="${col}-(\\d)"[^>]*>([^<]*)<`, 'g'))]
        .map((m) => Number(m[2].replace(/[^0-9]/g, '')));
    for (const deed of buildDeeds().filter((d) => d.kind === 'property')) {
      const card = deedCardHtml(deed);
      expect(read(card, 'solo'), deed.name).toEqual(deed.rentSolo);
      expect(read(card, 'monopoly'), deed.name).toEqual(deed.rentMonopoly);
    }
  });

  it('numbers the tiers 0 to 5 in document order', () => {
    const deed = buildDeeds().find((d) => d.kind === 'property')!;
    const card = deedCardHtml(deed);
    for (const col of ['solo', 'monopoly']) {
      const tiers = [...card.matchAll(new RegExp(`data-rent="${col}-(\\d)"`, 'g'))].map((m) => Number(m[1]));
      expect(tiers).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('prints the purchase, mortgage, repayment and build figures on each deed', () => {
    for (const deed of buildDeeds()) {
      const card = deedCardHtml(deed);
      expect(card, deed.name).toContain(deed.name);
      expect(card, deed.name).toMatch(new RegExp(`抵当[^0-9]{0,8}${deed.mortgage}\\b`));
      expect(card, deed.name).toMatch(new RegExp(`返済[^0-9]{0,8}${deed.repay}\\b`));
      expect(card, deed.name).toMatch(new RegExp(`購入[^0-9]{0,8}${deed.price}\\b`));
      if (deed.kind === 'property') {
        expect(card, deed.name).toMatch(new RegExp(`改装[^0-9]{0,12}${deed.buildCost}\\b`));
      }
    }
  });

  it('prints the convenience ladder and the utility rule on their own deeds', () => {
    const deeds = buildDeeds();
    const conv = deedCardHtml(deeds.find((d) => d.kind === 'convenience')!);
    const convDeed = deeds.find((d) => d.kind === 'convenience')!;
    const read = [...conv.matchAll(/data-rent="convenience-(\d)"[^>]*>([^<]*)</g)];
    expect(read.map((m) => Number(m[1]))).toEqual(convDeed.convenienceRent!.map((_, i) => i + 1));
    expect(read.map((m) => Number(m[2]))).toEqual(convDeed.convenienceRent);
    const util = deeds.find((d) => d.kind === 'utility')!;
    expect(deedCardHtml(util)).toContain(util.utilityNote);
  });

  it('places all twenty-eight deeds across the sheets', () => {
    const html = deedSheets().map((s) => s.html).join('');
    for (const deed of buildDeeds()) expect(html).toContain(deed.name);
  });

  it('lays seventy cards over five sheets and keeps every card text', () => {
    const sheets = cardSheets();
    expect(sheets).toHaveLength(5);
    const html = sheets.map((s) => s.html).join('');
    for (const card of CHANCE_CARDS) {
      expect(html).toContain(card.name);
      expect(html).toContain(card.description);
    }
  });

  it('keeps 一気飲み under its app name', () => {
    expect(cardSheets().map((s) => s.html).join('')).toContain('一気飲み');
  });

  it('fills each sheet to the grid capacity and sizes pieces from layout.ts', () => {
    const count = (html: string, cls: string) => html.split(`class="${cls}"`).length - 1;
    const deedGrid = gridFor(DEED_MM.widthMm, DEED_MM.heightMm);
    expect(deedSheets().map((s) => count(s.html, 'deed'))).toEqual(imposeCounts(28, deedGrid.perSheet));
    const cardGrid = gridFor(CARD_MM.widthMm, CARD_MM.heightMm);
    expect(cardSheets().map((s) => count(s.html, 'pcard'))).toEqual(imposeCounts(70, cardGrid.perSheet));
    expect(deedSheets()[0].html).toContain(`${DEED_MM.widthMm}mm`);
    expect(cardSheets()[0].html).toContain(`${CARD_MM.widthMm}mm`);
  });

  it('keeps the sheet caption in the flow, inside the 5mm margin', () => {
    for (const sheet of [...deedSheets(), ...cardSheets()]) {
      expect(sheet.html, sheet.name).toContain('sheet-note');
      expect(sheet.html, sheet.name).not.toMatch(/\.sheet-note\s*\{[^}]*(position\s*:\s*absolute|(?<![-\w])(top|right|bottom|left)\s*:)/);
    }
  });

  it('draws a cut line on every piece', () => {
    expect(deedSheets()[0].html).toMatch(/dashed/);
    expect(cardSheets()[0].html).toMatch(/dashed/);
  });
});

describe('print kit parts and score sheet', () => {
  it('prints the exemption chips, taxi tickets, level tiles and standees', () => {
    expect(partSheets()).toHaveLength(3);
    const html = partSheets().map((s) => s.html).join('');
    const count = (needle: string) => html.split(needle).length - 1;
    expect(count('data-chip="1"')).toBe(40);
    expect(count('data-chip="5"')).toBe(24);
    expect(count('data-chip="10"')).toBe(12);
    expect(count('data-part="taxi"')).toBe(12);
    expect(count('data-part="level"')).toBe(40); // Lv.1〜Lv.4と最大の5種×8
    expect(count('data-part="standee"')).toBe(6);
  });

  it('prints one on/off marker per player for each lasting card effect', () => {
    const html = partSheets().map((s) => s.html).join('');
    const count = (needle: string) => html.split(needle).length - 1;
    const LASTING = ['setIncomingMultiplier', 'setOutgoingMultiplier', 'setIncomingShield'];
    const lastingCards = [...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].filter((c) =>
      c.effects.some((e) => LASTING.includes(e.kind)),
    );
    expect(lastingCards.length).toBeGreaterThan(0);
    // 持続効果を持つカードが増えたら、対応するマーカーが無くてここで落ちる
    for (const card of lastingCards) expect(count(`data-label="${card.name}"`), card.name).toBe(6);
    // 休み中はカードではなく skipTurns の状態。カード由来の分とは別に明示する
    expect(count('data-label="休み中"')).toBe(6);
    expect(count('data-part="marker"')).toBe((lastingCards.length + 1) * 6);
    expect(count('data-label=')).toBe(count('data-part="marker"'));
  });

  it('gives each of six players a 10x20 grid up to the elimination line', () => {
    const { html } = scoreSheet();
    expect(DEFAULT_ELIMINATION_THRESHOLD).toBe(200);
    expect(html.split('data-tick').length - 1).toBe(6 * DEFAULT_ELIMINATION_THRESHOLD);
    expect(html.split('data-player-row').length - 1).toBe(6);
  });

  it('leaves room to write deferred drinks and an exemption tally for every player', () => {
    const rows = scoreSheet().html.split('data-player-row').slice(1);
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.split('data-field="deferred"').length - 1).toBe(1);
      expect(row.split('data-field="exemption"').length - 1).toBe(1);
    }
    expect(scoreSheet().html).toContain('先送り');
    expect(scoreSheet().html).toContain('免除権');
  });

  it('sets the page orientation through pageDocument, portrait by default', () => {
    expect(pageDocument('')).toMatch(/@page\s*\{\s*size:\s*210mm 297mm/);
    expect(pageDocument('', '', 'landscape')).toMatch(/@page\s*\{\s*size:\s*297mm 210mm/);
    expect(scoreSheet().html).toMatch(/@page\s*\{\s*size:\s*297mm 210mm/);
    for (const s of partSheets()) expect(s.html).toMatch(/@page\s*\{\s*size:\s*210mm 297mm/);
  });
});

describe('print kit rulebook and assets', () => {
  const sheets = rulebookSheets();
  /** data-box="name" の要素の中身。箱は入れ子にしない */
  const box = (html: string, name: string): string => {
    const m = html.match(new RegExp(`<section data-box="${name}"[^>]*>([\\s\\S]*?)</section>`));
    expect(m, name).not.toBeNull();
    return m![1];
  };
  const sectionText = (name: string): string =>
    box(sheets.map((s) => s.html).join(''), name).replace(/<[^>]+>/g, '');

  it('is two A4 portrait sheets named rulebook-1 and rulebook-2', () => {
    expect(sheets.map((s) => s.name)).toEqual(['rulebook-1', 'rulebook-2']);
    for (const s of sheets) expect(s.html).toMatch(/@page\s*\{\s*size:\s*210mm 297mm/);
  });

  it('prints the drinking-safety promises and the card-name caveat', () => {
    const html = rulebookSheets().map((s) => s.html).join('');
    for (const promise of ['一気飲みをしない', '飲めない人に飲ませない', 'ノンアル', '運転']) {
      expect(html).toContain(promise);
    }
    expect(html).toContain('20歳');
    expect(html).toMatch(/カード名は演出/);
  });

  it('keeps the promises and the caveat in one box, caveat directly under the list', () => {
    const promises = box(sheets[0].html, 'promises');
    for (const promise of ['20歳', '一気飲みをしない', '飲めない人に飲ませない', 'ノンアル', '運転しない']) {
      expect(promises, promise).toContain(promise);
    }
    const lastPromise = promises.lastIndexOf('</li>');
    const caveat = promises.indexOf('data-caveat');
    expect(lastPromise).toBeGreaterThan(-1);
    expect(caveat).toBeGreaterThan(lastPromise);
    const caveatText = promises.slice(caveat).replace(/<[^>]+>/g, '');
    expect(caveatText).toContain('カード名は演出であって、実際に一気飲みはしません');
    // 約束ごとの箱以外には置かない(離れた場所で言い直させない)
    expect(sheets[1].html).not.toContain('data-caveat');
  });

  it('explains how to play and how each drink-cost mechanism works', () => {
    expect(sectionText('flow')).toContain('サイコロ');
    expect(sectionText('flow')).toContain('GO');
    const cost = sectionText('drink-cost');
    for (const word of ['権利書', '早見表', '免除権', '先送り']) expect(cost, word).toContain(word);
    expect(sectionText('build')).toContain('改装');
    expect(sectionText('mortgage')).toContain('抵当');
    expect(sectionText('negotiate')).toContain('交渉');
    const out = sectionText('elimination');
    for (const word of ['脱落', '順位', String(DEFAULT_ELIMINATION_THRESHOLD)]) expect(out, word).toContain(word);
  });

  it('spells out every way the paper version differs from the app', () => {
    const diffs = sectionText('differences');
    for (const [diff, hint] of [
      ['ふつう', '成長率'],
      ['捨て札', '切り直'],
      ['店名', '省略'],
      ['終了条件', '最初の脱落'],
    ]) {
      expect(diffs, diff).toContain(diff);
      expect(diffs, hint).toContain(hint);
    }
    expect(diffs).toContain('最後の1人');
    expect(diffs).toContain('枚数');
  });

  it('never reaches the public edition through the #brand alias', () => {
    const dir = 'scripts/print-kit';
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    for (const file of walk(dir)) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toContain('#brand');
      expect(source, file).not.toContain('hashigoroku');
    }
  });

  it('fails loudly when a required asset is missing, naming the path it searched', () => {
    const root = mkdtempSync(join(tmpdir(), 'printkit-'));
    expect(() => requireAsset('corners/go.svg', root)).toThrow(MissingAssetError);
    expect(() => requireAsset('corners/go.svg', root)).toThrow(join(root, 'corners/go.svg'));
    writeFileSync(join(root, 'present.svg'), '<svg/>');
    expect(requireAsset('present.svg', root)).toBe(join(root, 'present.svg'));
  });

  it('defaults the asset root to app/print-assets', () => {
    expect(() => requireAsset('definitely-not-here.svg')).toThrow(/print-assets/);
  });

  it('collects every sheet in printing order', () => {
    const names = allSheets().map((s) => s.name);
    expect(names.slice(0, 4)).toEqual(['board-1-tl', 'board-2-tr', 'board-3-bl', 'board-4-br']);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(19);
    expect(names.slice(-3)).toEqual(['score', 'rulebook-1', 'rulebook-2']);
  });

  it('rejects non-positive perSheet in imposeCounts instead of looping forever', () => {
    expect(() => imposeCounts(10, 0)).toThrow(RangeError);
    expect(() => imposeCounts(10, -1)).toThrow(RangeError);
  });
});
