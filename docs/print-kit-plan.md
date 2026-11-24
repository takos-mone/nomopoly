# 飲もポリー 印刷キット 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 家庭用A4プリンターで刷れる飲もポリーのボードゲーム一式を、リポジトリのゲームデータから自動生成するPDF生成器を作る。

**Architecture:** 純粋なTypeScriptモジュールがゲームデータを印刷用のデータ構造に変換し、HTML文字列を組み立てる。ここは `app/tests/print-kit.test.ts` から直接importして検証する。出力側は `.mjs` のランナーで、Viteの `ssrLoadModule` でそのTSを読み、Playwrightの `page.pdf()` でA4のベクタPDFを書き出す。新しい依存は増やさない。

**Tech Stack:** TypeScript 6 / Vite 8 (`createServer().ssrLoadModule`) / Playwright 1.63 (`chromium.launch().pdf()`) / Vitest 5 / Node ESM (`"type": "module"`)

**Spec:** [docs/print-kit-design.md](./print-kit-design.md)

## Global Constraints

- 対象は**飲もポリー版のみ**。`#brand` 別名を使わず `src/brands/nomopoly.ts` を直接importする
- **新しい依存を追加しない。** vite・@playwright/test・vitest は既に `devDependencies` にある
- A4は 210×297mm、余白5mmとして**有効面200×287mm**。フチなし印刷と両面印刷に依存しない
- 盤は **390mm角**。角マスは通常マスの奥行と同じ正方形で、**通常マスの幅に対する比は1.68**。
  マスの寸法は丸めた値を焼き込まず、`390 / (2×1.68 + 9)` から導出する
  (通常マス 31.5534mm幅 × 53.0097mm奥行、角マス 53.0097mm角。表示上は31.55 / 53.01)
- 1シートあたりの作画域は **195mm**、重ね代 **5mm**
- 権利書 **56×86mm**、チャンス・共同基金 **44×68mm**
- 成長率は **`"normal"`(公比1.35)** に固定。`RENT_BASE_RATE=0.3`、独占倍率 `1.5`
- 書体は Jost / Zen Maru Gothic / Yusei Magic。**ITC Kabel Std は使わない**
- 生成物 `app/dist-print/` と素材 `app/print-assets/` は `.gitignore` に入れる
- 数値は一切ハードコードせず `src/data/board.ts` と `src/logic/rent.ts` から導出する

## Review Focus

1. **日本語フォントがPDFに埋め込まれず豆腐になる** — Webフォントの読み込みを待たずに `page.pdf()` すると、刷って初めて気づく。Task 7 でフォント読み込み完了を検証し、未読込なら失敗させる
2. **店名がマスの幅を超えてはみ出す** — 31.55mmは余裕が2.2mmしかない。Task 3 で40マス全部の実測幅を検査する
3. **面付けの端数シート** — 権利書28枚は9/9/9/**1**、カード70枚は16×4+**6**で最後が半端になる。Task 2 で端数を検証する
4. **価格や成長率を変えても権利書の数字が追随しない** — リテラルが紛れ込むと気づけない。Task 1 で `calcPropertyRent` の出力と一致することを検証する
5. **`chrome` チャンネルが無い環境でランナーが落ちる** — ローカルはGoogle Chrome、CIはPlaywright Chromium。Task 7 でフォールバックする

---

## File Structure

| ファイル | 責任 |
| --- | --- |
| `app/scripts/print-kit/data.ts` | ゲームデータ → 権利書28枚と山札70枚の印刷用データ |
| `app/scripts/print-kit/layout.ts` | 寸法定数と面付け計算 |
| `app/scripts/print-kit/render/page.ts` | A4ページの共通フレーム(`@page`、書体、トンボ) |
| `app/scripts/print-kit/render/board.ts` | 盤面4シートのHTML |
| `app/scripts/print-kit/render/deeds.ts` | 権利書シートのHTML |
| `app/scripts/print-kit/render/cards.ts` | チャンス・共同基金シートのHTML |
| `app/scripts/print-kit/render/parts.ts` | チップ・状態マーカー・コマ・レベルタイル |
| `app/scripts/print-kit/render/score.ts` | スコアシート |
| `app/scripts/print-kit/render/rulebook.ts` | ルールブック |
| `app/scripts/print-kit/assets.ts` | `print-assets/` の存在確認 |
| `app/scripts/print-kit/index.ts` | 全シートを組み立てて `Sheet[]` を返す |
| `app/scripts/print-kit/run.mjs` | Viteローダー + Playwright でPDF出力 |
| `app/tests/print-kit.test.ts` | 上の純粋モジュールの検証 |

---

### Task 1: 権利書と山札のデータ

**Files:**
- Create: `app/scripts/print-kit/data.ts`
- Create: `app/tests/print-kit.test.ts`
- Modify: `app/tsconfig.app.json` (`include` に `"scripts/print-kit"` を追加)

**Interfaces:**
- Consumes: `src/data/board.ts` の `BOARD`・`COLOR_GROUP_LABEL`、`src/data/cards.ts` の `CHANCE_CARDS`・`COMMUNITY_CHEST_CARDS`・`cardWeight`、`src/logic/rent.ts` の `calcPropertyRent`・`calcBuildCost`・`calcMortgageExemption`・`CONVENIENCE_RENT_BY_COUNT`・`MAX_SHOP_LEVEL`
- Produces:
  ```ts
  export interface Deed {
    squareId: number; name: string; kind: "property" | "convenience" | "utility";
    colorGroup: string | null; groupLabel: string | null; price: number;
    buildCost: number | null;          // property のみ
    mortgage: number; repay: number;
    rentSolo: number[] | null;         // property のみ、長さ6 (Lv0〜最大)
    rentMonopoly: number[] | null;     // property のみ、長さ6
    convenienceRent: number[] | null;  // convenience のみ、長さ4
    utilityNote: string | null;        // utility のみ
  }
  export interface PrintCard {
    pile: "chance" | "communityChest"; id: string; name: string; description: string;
    copyIndex: number; copyTotal: number;
  }
  export function buildDeeds(): Deed[]
  export function buildDeck(pile: "chance" | "communityChest"): PrintCard[]
  ```

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts`
Expected: FAIL — `Failed to resolve import "../scripts/print-kit/data"`

- [ ] **Step 3: Implement `buildDeeds()` と `buildDeck()` in `app/scripts/print-kit/data.ts`**

`BOARD` を `isOwnable` で絞り、種別ごとに欄を埋める。物件のレベルは0から `MAX_SHOP_LEVEL` まで。`utilityNote` は「サイコロを1個振り、出た目のunit飲む(2社とも同じ所有者なら×2)」。`buildDeck` は `cardWeight(card)` 回ぶん同じカードを並べ、`copyIndex`/`copyTotal` に何枚目かを入れる。

- [ ] **Step 4: Add `"scripts/print-kit"` to the `include` array in `app/tsconfig.app.json`**

- [ ] **Step 5: Run the tests and the type check**

Run: `cd app && npx vitest run tests/print-kit.test.ts && npx tsc -b && npm run lint`
Expected: すべてPASS

- [ ] **Step 6: Commit**

```bash
git add app/scripts/print-kit/data.ts app/tests/print-kit.test.ts app/tsconfig.app.json
git commit -m "feat(print-kit): derive deed and deck data from the game rules"
```

---

### Task 2: 寸法と面付け

**Files:**
- Create: `app/scripts/print-kit/layout.ts`
- Modify: `app/tests/print-kit.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const SHEET = { widthMm: 210, heightMm: 297, marginMm: 5 } as const;
  export const BOARD_SIDE_MM = 390;
  /** 角マスの一辺 ÷ 通常マスの幅。実物の盤のおよその比 */
  export const CORNER_RATIO = 1.68;
  /** 丸めた値を焼き込まない。11トラックの合計が BOARD_SIDE_MM に厳密に一致する */
  export const BOARD_MM: {
    sideMm: number; tileWidthMm: number; tileDepthMm: number; cornerMm: number;
  };
  export const OVERLAP_MM = 5;
  export const DEED_MM = { widthMm: 56, heightMm: 86 } as const;
  export const CARD_MM = { widthMm: 44, heightMm: 68 } as const;
  /** 盤を4枚に割ったときの、各シートが受け持つ作画域(mm, 盤の左上が原点) */
  export interface BoardQuadrant { row: 0 | 1; col: 0 | 1; xMm: number; yMm: number; sizeMm: number }
  export function boardQuadrants(): BoardQuadrant[]
  /** n個を1シートcols×rowsで並べたときの、シートごとの個数 */
  export function imposeCounts(total: number, perSheet: number): number[]
  export function gridFor(itemWidthMm: number, itemHeightMm: number): { cols: number; rows: number; perSheet: number }
  ```

- [ ] **Step 1: Write the failing test**

```ts
import { BOARD_MM, DEED_MM, CARD_MM, OVERLAP_MM, boardQuadrants, gridFor, imposeCounts } from '../scripts/print-kit/layout';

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit layout"`
Expected: FAIL — モジュールが見つからない

- [ ] **Step 3: Implement the constants and the three functions in `app/scripts/print-kit/layout.ts`**

`gridFor` は有効面(200×287mm)を切り上げなしで割った商。`imposeCounts` は端数シートを落とさないこと。

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit layout"`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/scripts/print-kit/layout.ts app/tests/print-kit.test.ts
git commit -m "feat(print-kit): fix the sheet dimensions and imposition"
```

---

### Task 3: ページフレームと盤面

**Files:**
- Create: `app/scripts/print-kit/render/page.ts`
- Create: `app/scripts/print-kit/render/board.ts`
- Modify: `app/tests/print-kit.test.ts`

**Interfaces:**
- Consumes: Task 2 の `BOARD_MM` / `boardQuadrants` / `SHEET`、`src/logic/layout.ts` の `squareGridPosition`、`src/data/board.ts` の `BOARD` と `COLOR_GROUP_HEX`、`src/brands/nomopoly.ts` の `brand`
- Produces — `render/page.ts`:
  ```ts
  export interface Sheet { name: string; html: string }
  /** 1枚分のHTML文書。@page で用紙を固定し、Webフォントを読み込む */
  export function pageDocument(bodyHtml: string, extraCss?: string): string
  ```
- Produces — `render/board.ts`:
  ```ts
  export function boardSheets(): Sheet[]   // 長さ4
  /** 文字をマスに収めるための実測用。テストとレンダラが同じ値を見る */
  export const TILE_NAME_FONT_MM = 2.6;
  export function tileUsableWidthMm(): number
  ```

- [ ] **Step 1: Write the failing test**

```ts
import { pageDocument } from '../scripts/print-kit/render/page';
import { TILE_NAME_FONT_MM, boardSheets, tileUsableWidthMm } from '../scripts/print-kit/render/board';
import { BOARD } from '../src/data/board';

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit board"`
Expected: FAIL — モジュールが見つからない

- [ ] **Step 3: Implement `pageDocument()` in `app/scripts/print-kit/render/page.ts`**

`<!doctype html>` から始まる完全な文書を返す。`@page { size: 210mm 297mm; margin: 0 }`、本文に5mmのパディング、Google Fontsの `<link>`(Jost 600/700・Yusei Magic・Zen Maru Gothic 400/500/700/900)、`printBackground` 前提の背景指定。

- [ ] **Step 4: Implement `boardSheets()` in `app/scripts/print-kit/render/board.ts`**

11×11のCSS Gridを390mm角で組み、`boardQuadrants()` ごとに `transform: translate(-xMm, -yMm)` でずらして該当部分だけを見せる。マスの向きは `squareGridPosition` の辺ごとに0/90/180/-90度。回転するマスは縦横を入れ替えた内側要素に回転をかける(そうしないと枠からはみ出す)。色帯は盤の内側、マス奥行の18%。重ね代の領域には `data-overlap` を付けた目印を描く。中央は `brand.latin` を Jost で組んだ対角の帯。

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit board"`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/scripts/print-kit/render/page.ts app/scripts/print-kit/render/board.ts app/tests/print-kit.test.ts
git commit -m "feat(print-kit): render the board across four A4 sheets"
```

---

### Task 4: 権利書とカードのシート

**Files:**
- Create: `app/scripts/print-kit/render/deeds.ts`
- Create: `app/scripts/print-kit/render/cards.ts`
- Modify: `app/tests/print-kit.test.ts`

**Interfaces:**
- Consumes: Task 1 の `buildDeeds` / `buildDeck`、Task 2 の `DEED_MM` / `CARD_MM` / `gridFor` / `imposeCounts`、Task 3 の `Sheet` / `pageDocument`
- Produces — `render/deeds.ts`:
  ```ts
  /** 権利書1枚ぶんのHTML。飲み代の各段は data-rent="solo-<級>" / "monopoly-<級>" を持つ */
  export function deedCardHtml(deed: Deed): string
  export function deedSheets(): Sheet[]   // 長さ4
  ```
- Produces — `render/cards.ts`: `export function cardSheets(): Sheet[]`（長さ5）

- [ ] **Step 1: Write the failing test**

```ts
import { deedCardHtml, deedSheets } from '../scripts/print-kit/render/deeds';
import { cardSheets } from '../scripts/print-kit/render/cards';
import { buildDeeds } from '../scripts/print-kit/data';
import { CHANCE_CARDS } from '../src/data/cards';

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
    for (const n of [3, 6, 9, 12]) expect(conv).toMatch(new RegExp(`>${n}\\b`));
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
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit deeds and cards"`
Expected: FAIL — モジュールが見つからない

- [ ] **Step 3: Implement `deedSheets()` in `app/scripts/print-kit/render/deeds.ts`**

1枚のカードは、色帯＋店名／飲み代6段×2列(単独・独占)／改装費／購入価格／抵当額と返済額。コンビニは所有軒数1〜4の4段、ユーティリティは `utilityNote` の一文。`gridFor` と `imposeCounts` でシートに割り付け、切り取り線を引く。

- [ ] **Step 4: Implement `cardSheets()` in `app/scripts/print-kit/render/cards.ts`**

チャンス45枚と共同基金25枚を続けて並べる。山の別が見分けられるよう、カード上端の帯をチャンス＝山吹、共同基金＝青にする。同じカードの複製は `copyIndex` を小さく隅に刷り、抜けに気づけるようにする。

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit deeds and cards"`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/scripts/print-kit/render/deeds.ts app/scripts/print-kit/render/cards.ts app/tests/print-kit.test.ts
git commit -m "feat(print-kit): render the title deeds and both card piles"
```

---

### Task 5: チップ・コマ・レベルタイル・スコアシート

**Files:**
- Create: `app/scripts/print-kit/render/parts.ts`
- Create: `app/scripts/print-kit/render/score.ts`
- Modify: `app/tests/print-kit.test.ts`

**Interfaces:**
- Consumes: Task 3 の `Sheet` / `pageDocument`、`src/data/playerColors.ts` の `PLAYER_COLORS` / `PLAYER_EMOJIS`、`src/logic/elimination.ts` の `DEFAULT_ELIMINATION_THRESHOLD`
- Produces: `export function partSheets(): Sheet[]`(長さ3: チップと状態マーカーで1枚、コマとレベルタイルで2枚) / `export function scoreSheet(): Sheet`

- [ ] **Step 1: Write the failing test**

```ts
import { partSheets } from '../scripts/print-kit/render/parts';
import { scoreSheet } from '../scripts/print-kit/render/score';
import { DEFAULT_ELIMINATION_THRESHOLD } from '../src/logic/elimination';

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
    for (const label of ['倍プッシュ', '今夜は無礼講', '今日は休み', '休み中']) {
      expect(html.split(label).length - 1).toBe(6);
    }
  });

  it('gives each of six players a 10x20 grid up to the elimination line', () => {
    const { html } = scoreSheet();
    expect(DEFAULT_ELIMINATION_THRESHOLD).toBe(200);
    expect(html.split('data-tick').length - 1).toBe(6 * DEFAULT_ELIMINATION_THRESHOLD);
    expect(html.split('data-player-row').length - 1).toBe(6);
  });

  it('leaves room to write deferred drinks and an exemption tally', () => {
    const { html } = scoreSheet();
    expect(html).toContain('先送り');
    expect(html).toContain('免除権');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit parts and score sheet"`
Expected: FAIL — モジュールが見つからない

- [ ] **Step 3: Implement `partSheets()` in `app/scripts/print-kit/render/parts.ts`**

チップは円形、額面ごとに色を変える。コマは折り線を入れた台紙で、色は `PLAYER_COLORS`、印は `PLAYER_EMOJIS`。レベルタイルは Lv.1〜Lv.4 と「最大」の5種を各8枚。状態マーカーは4種×6人分。

- [ ] **Step 4: Implement `scoreSheet()` in `app/scripts/print-kit/render/score.ts`**

A4横。1人あたり10列×20段の格子に `data-tick` を振る。段の左に10刻みの目盛り、行ごとに名前欄・先送り欄・免除権欄。

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit parts and score sheet"`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/scripts/print-kit/render/parts.ts app/scripts/print-kit/render/score.ts app/tests/print-kit.test.ts
git commit -m "feat(print-kit): render the chips, standees and score sheet"
```

---

### Task 6: ルールブックと素材チェック

**Files:**
- Create: `app/scripts/print-kit/render/rulebook.ts`
- Create: `app/scripts/print-kit/assets.ts`
- Create: `app/scripts/print-kit/index.ts`
- Modify: `app/tests/print-kit.test.ts`

**Interfaces:**
- Consumes: すべての `*Sheets()`、`src/components/AgeGate.tsx` の注意書き文言
- Produces:
  ```ts
  export function rulebookSheets(): Sheet[]
  export class MissingAssetError extends Error {}
  /** 無ければ MissingAssetError を投げる。見つかった絶対パスを返す */
  export function requireAsset(relativePath: string, root?: string): string
  export function allSheets(): Sheet[]
  ```

- [ ] **Step 1: Write the failing test**

```ts
import { rulebookSheets } from '../scripts/print-kit/render/rulebook';
import { MissingAssetError, requireAsset } from '../scripts/print-kit/assets';
import { allSheets } from '../scripts/print-kit';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('print kit rulebook and assets', () => {
  it('prints the drinking-safety promises and the card-name caveat', () => {
    const html = rulebookSheets().map((s) => s.html).join('');
    for (const promise of ['一気飲みをしない', '飲めない人に飲ませない', 'ノンアル', '運転']) {
      expect(html).toContain(promise);
    }
    expect(html).toContain('20歳');
    expect(html).toMatch(/カード名は演出/);
  });

  it('spells out every way the paper version differs from the app', () => {
    const html = rulebookSheets().map((s) => s.html).join('');
    for (const diff of ['ふつう', '捨て札', '店名', '終了条件']) expect(html).toContain(diff);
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

  it('fails loudly when a required asset is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'printkit-'));
    expect(() => requireAsset('corners/go.svg', root)).toThrow(MissingAssetError);
    writeFileSync(join(root, 'present.svg'), '<svg/>');
    expect(requireAsset('present.svg', root)).toBe(join(root, 'present.svg'));
  });

  it('collects every sheet in printing order', () => {
    const names = allSheets().map((s) => s.name);
    expect(names.slice(0, 4)).toEqual(['board-1-tl', 'board-2-tr', 'board-3-bl', 'board-4-br']);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(19);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit.test.ts -t "print kit rulebook and assets"`
Expected: FAIL — モジュールが見つからない

- [ ] **Step 3: Implement `requireAsset()` と `MissingAssetError` in `app/scripts/print-kit/assets.ts`**

既定のルートは `app/print-assets`。`existsSync` で確かめ、無ければ探した絶対パスを本文に含めて `MissingAssetError` を投げる。

- [ ] **Step 4: Implement `rulebookSheets()` in `app/scripts/print-kit/render/rulebook.ts`**

A4 2枚。1枚目は年齢確認と約束ごと、遊び方の流れ。2枚目は飲み代の読み方・改装・抵当・交渉・脱落と順位、そしてアプリ版との違い(成長率は「ふつう」固定／カードの重みは枚数で再現／引いたカードは捨て札／店名の付け替えは省略)。約束ごとの直下に「カード名は演出であって、実際に一気飲みはしません」の一文を置く。

- [ ] **Step 5: Implement `allSheets()` in `app/scripts/print-kit/index.ts`**

盤4 → 権利書4 → カード5 → チップ類2 → スコア1 → ルール2 の順に連結する(計19)。

- [ ] **Step 6: Run the whole suite**

Run: `cd app && npx vitest run tests/print-kit.test.ts && npx tsc -b && npm run lint`
Expected: すべてPASS

- [ ] **Step 7: Commit**

```bash
git add app/scripts/print-kit/render/rulebook.ts app/scripts/print-kit/assets.ts app/scripts/print-kit/index.ts app/tests/print-kit.test.ts
git commit -m "feat(print-kit): add the rulebook, asset guard and sheet index"
```

---

### Task 7: ランナーとnpm script

**Files:**
- Create: `app/scripts/print-kit/run.mjs`
- Modify: `app/package.json` (`scripts` に `print-kit` を追加)
- Modify: `app/.gitignore` (`dist-print` と `print-assets` を追加)
- Modify: `README.md` (印刷キットの節を追加)
- Test: `app/tests/print-kit-output.test.ts`

**Interfaces:**
- Consumes: Task 6 の `allSheets()`
- Produces: `app/dist-print/<name>.pdf` を19枚

- [ ] **Step 1: Write the failing test**

```ts
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('print kit output', () => {
  it('writes one A4 PDF per sheet with the fonts embedded', () => {
    rmSync('dist-print', { recursive: true, force: true });
    execFileSync('node', ['scripts/print-kit/run.mjs'], { stdio: 'pipe' });
    expect(existsSync('dist-print/board-1-tl.pdf')).toBe(true);
    expect(existsSync('dist-print/score.pdf')).toBe(true);
    const pdf = readFileSync('dist-print/board-1-tl.pdf', 'latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    // Chromium は使った書体をサブセット化して埋め込む。名前が出なければ豆腐になっている
    expect(pdf).toMatch(/ZenMaruGothic|Jost/);
  }, 180_000);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run tests/print-kit-output.test.ts`
Expected: FAIL — `scripts/print-kit/run.mjs` が無い

- [ ] **Step 3: Implement `app/scripts/print-kit/run.mjs`**

```js
// 1. Vite を middlewareMode で起動し、ssrLoadModule("/scripts/print-kit/index.ts") で allSheets() を得る
// 2. chromium.launch({ channel: "chrome" }) を試し、失敗したら chromium.launch() にフォールバック
// 3. 各シートで page.setContent(html, { waitUntil: "load" }) のあと
//    await page.evaluate(() => document.fonts.ready) と
//    document.fonts.check('1em "Zen Maru Gothic"') を確かめ、false なら throw
// 4. page.pdf({ path, width: "210mm", height: "297mm", printBackground: true, margin: 0 })
```

Vite は `createServer({ root: process.cwd(), logLevel: "error", appType: "custom", server: { middlewareMode: true, hmr: false, watch: null } })` で起動し、最後に `close()` する。

- [ ] **Step 4: Add the script and the ignores**

`app/package.json` の `scripts` に `"print-kit": "node scripts/print-kit/run.mjs"`。
`app/.gitignore` に `dist-print` と `print-assets` を追加する(`dist` は名指しなので `dist-print` は無視されない)。

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run tests/print-kit-output.test.ts`
Expected: PASS、`app/dist-print/` に19枚のPDF

- [ ] **Step 6: Verify the whole suite still passes**

Run: `cd app && npm test && npx tsc -b && npm run lint`
Expected: すべてPASS。`git status` に `dist-print/` と `print-assets/` が出ないこと

- [ ] **Step 7: Add a 印刷キット section to `README.md`**

`npm run print-kit` の使い方、A4×4枚の貼り合わせ、普通紙に刷って厚紙に貼ること、素材が無いと失敗すること、配布しないこと。

- [ ] **Step 8: Commit**

```bash
git add app/scripts/print-kit/run.mjs app/tests/print-kit-output.test.ts app/package.json app/.gitignore README.md
git commit -m "feat(print-kit): generate the A4 PDF set with one command"
```
