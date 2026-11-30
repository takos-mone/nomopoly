import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allSheets } from '../scripts/print-kit';
import { assertFontsLoaded, assertWithinPrintableArea, launchBrowser } from '../scripts/print-kit/run.mjs';
import { pageDocument } from '../scripts/print-kit/render/page';

describe('print kit output', () => {
  it('writes one A4 PDF per sheet with the fonts embedded and expected page sizes', () => {
    rmSync('dist-print', { recursive: true, force: true });
    execFileSync('node', ['scripts/print-kit/run.mjs'], { stdio: 'pipe' });

    const expectedNames = allSheets().map((s) => `${s.name}.pdf`).sort();
    const actualFiles = readdirSync('dist-print').filter((f) => f.endsWith('.pdf')).sort();
    expect(actualFiles).toEqual(expectedNames);
    expect(actualFiles).toHaveLength(19);

    expect(existsSync('dist-print/board-1-tl.pdf')).toBe(true);
    expect(existsSync('dist-print/score.pdf')).toBe(true);

    const boardPdf = readFileSync('dist-print/board-1-tl.pdf', 'latin1');
    expect(boardPdf.startsWith('%PDF-')).toBe(true);
    // Chromium は使った書体をサブセット化して埋め込む。名前が出なければ豆腐になっている
    expect(boardPdf).toMatch(/ZenMaruGothic|Jost/);

    // score.pdf は A4 横 (297x210mm)、board-1-tl.pdf は A4 縦 (210x297mm)
    const parseMediaBox = (pdf: string) => {
      const m = pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
      expect(m).not.toBeNull();
      return { width: Number(m![1]), height: Number(m![2]) };
    };
    const boardBox = parseMediaBox(boardPdf);
    expect(boardBox.height).toBeGreaterThan(boardBox.width);

    const scorePdf = readFileSync('dist-print/score.pdf', 'latin1');
    expect(scorePdf.startsWith('%PDF-')).toBe(true);
    const scoreBox = parseMediaBox(scorePdf);
    expect(scoreBox.width).toBeGreaterThan(scoreBox.height);
  }, 180_000);

  it('rejects sheets whose elements overflow the printable area or miss web fonts', async () => {
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      const overflowHtml = pageDocument('<div class="too-tall" style="height:295mm">overflow</div>');
      await page.setContent(overflowHtml, { waitUntil: 'load' });
      await expect(assertWithinPrintableArea(page, 'overflow-test')).rejects.toThrow(/はみ出しています/);

      const blockedPage = await browser.newPage();
      await blockedPage.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
      await blockedPage.setContent(pageDocument('<p>あいうえお</p>'), { waitUntil: 'load' });
      await expect(assertFontsLoaded(blockedPage, 'font-test')).rejects.toThrow(/読み込めていません/);
    } finally {
      await browser.close();
    }
  }, 30_000);
});
