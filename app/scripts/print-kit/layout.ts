/** A4 and print-kit dimensions in mm. Every coordinate in the kit derives from here. */

export const SHEET = { widthMm: 210, heightMm: 297, marginMm: 5 } as const;
export const BOARD_SIDE_MM = 390;
/** 角マスの一辺 ÷ 通常マスの幅。実物の盤のおよその比 */
export const CORNER_RATIO = 1.68;

const TILE_WIDTH_MM = BOARD_SIDE_MM / (2 * CORNER_RATIO + 9);

/** 丸めた値を焼き込まない。11トラックの合計が BOARD_SIDE_MM に厳密に一致する */
export const BOARD_MM: { sideMm: number; tileWidthMm: number; tileDepthMm: number; cornerMm: number } = {
  sideMm: BOARD_SIDE_MM,
  tileWidthMm: TILE_WIDTH_MM,
  tileDepthMm: TILE_WIDTH_MM * CORNER_RATIO,
  cornerMm: TILE_WIDTH_MM * CORNER_RATIO,
};
export const OVERLAP_MM = 5;
export const DEED_MM = { widthMm: 56, heightMm: 86 } as const;
export const CARD_MM = { widthMm: 44, heightMm: 68 } as const;

/** 盤を4枚に割ったときの、各シートが受け持つ作画域(mm, 盤の左上が原点) */
export interface BoardQuadrant { row: 0 | 1; col: 0 | 1; xMm: number; yMm: number; sizeMm: number }

export function boardQuadrants(): BoardQuadrant[] {
  const sizeMm = BOARD_MM.sideMm / 2;
  const quads: BoardQuadrant[] = [];
  for (const row of [0, 1] as const) {
    for (const col of [0, 1] as const) {
      quads.push({ row, col, xMm: col * sizeMm, yMm: row * sizeMm, sizeMm });
    }
  }
  return quads;
}

/** n個を1シートcols×rowsで並べたときの、シートごとの個数 */
export function imposeCounts(total: number, perSheet: number): number[] {
  if (!Number.isInteger(perSheet) || perSheet <= 0) {
    throw new RangeError(`perSheet must be a positive integer (got ${perSheet})`);
  }
  const counts: number[] = [];
  for (let left = total; left > 0; left -= perSheet) counts.push(Math.min(left, perSheet));
  return counts;
}

export function gridFor(itemWidthMm: number, itemHeightMm: number): { cols: number; rows: number; perSheet: number } {
  const cols = Math.floor((SHEET.widthMm - 2 * SHEET.marginMm) / itemWidthMm);
  const rows = Math.floor((SHEET.heightMm - 2 * SHEET.marginMm) / itemHeightMm);
  return { cols, rows, perSheet: cols * rows };
}

/** 免除権チップ(切りやすい長方形)・タクシーチケット・コマ(二つ折りの台紙)・レベルタイルの寸法 */
export const CHIP_MM = { widthMm: 25, heightMm: 14 } as const;
export const TAXI_MM = { widthMm: 48, heightMm: 20 } as const;
export const STANDEE_MM = { widthMm: 32, heightMm: 90 } as const;
export const LEVEL_TILE_MM = { widthMm: 24, heightMm: 24 } as const;
