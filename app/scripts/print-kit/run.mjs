import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const APP_ROOT = resolve(import.meta.dirname, "../..");
const OUT_DIR = resolve(APP_ROOT, "dist-print");

/**
 * 印字可能域(body の padding の内側)から、可視要素がはみ出していないかを検査する。
 * scrollHeight > clientHeight はグリフの箱の高さで誤検知するため使わず、矩形の境界を比較する。
 * @param {import("playwright").Page} page
 * @param {string} sheetName
 */
export async function assertWithinPrintableArea(page, sheetName) {
  const violations = await page.evaluate(() => {
    const body = document.body;
    const bodyRect = body.getBoundingClientRect();
    const bodyStyle = getComputedStyle(body);
    const minX = bodyRect.left + parseFloat(bodyStyle.paddingLeft);
    const minY = bodyRect.top + parseFloat(bodyStyle.paddingTop);
    const maxX = bodyRect.right - parseFloat(bodyStyle.paddingRight);
    const maxY = bodyRect.bottom - parseFloat(bodyStyle.paddingBottom);
    const pxPerMm = 96 / 25.4;
    // サブピクセルの丸め誤差(0.2mm ≒ 0.75px)は許容する
    const tol = 0.75;
    const found = [];

    const visit = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        if (r.left < minX - tol || r.top < minY - tol || r.right > maxX + tol || r.bottom > maxY + tol) {
          found.push({
            tag: el.tagName.toLowerCase() + (el.className ? `.${String(el.className).trim().replace(/\s+/g, ".")}` : ""),
            rectMm: {
              left: +(r.left / pxPerMm).toFixed(2),
              top: +(r.top / pxPerMm).toFixed(2),
              right: +(r.right / pxPerMm).toFixed(2),
              bottom: +(r.bottom / pxPerMm).toFixed(2),
            },
            boundsMm: {
              minX: +(minX / pxPerMm).toFixed(2),
              minY: +(minY / pxPerMm).toFixed(2),
              maxX: +(maxX / pxPerMm).toFixed(2),
              maxY: +(maxY / pxPerMm).toFixed(2),
            },
          });
        }
      }
      // 盤の四分円切り抜き枠(.board-shift)と中央の斜めロゴ枠(.center)は意図的に親枠でクリップするため、その内部は追わない
      if (el.classList.contains("board-shift") || el.classList.contains("center")) return;
      for (const child of el.children) visit(child);
    };

    for (const child of body.children) visit(child);
    return found;
  });

  if (violations.length > 0) {
    const first = violations[0];
    throw new Error(
      `印字可能域からはみ出しています (${sheetName}): ${first.tag} rect=${JSON.stringify(first.rectMm)} bounds=${JSON.stringify(first.boundsMm)}`,
    );
  }
}

/**
 * Webフォントが読み込まれていることを確かめる。未読込のまま刷ると豆腐になるため失敗させる。
 * @param {import("playwright").Page} page
 * @param {string} sheetName
 */
export async function assertFontsLoaded(page, sheetName) {
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() => {
    const faces = [...document.fonts];
    const hasError = faces.some((f) => f.status === "error");
    const hasZenMaru = faces.some(
      (f) => f.family.replace(/['"]/g, "") === "Zen Maru Gothic" && f.status === "loaded",
    );
    return !hasError && hasZenMaru;
  });
  if (!loaded) {
    throw new Error(`フォント "Zen Maru Gothic" が読み込めていません (${sheetName})`);
  }
}

export async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch {
    return await chromium.launch();
  }
}

export async function generatePrintKit(outDir = OUT_DIR) {
  const vite = await createServer({
    root: APP_ROOT,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });

  let browser;
  try {
    const { allSheets } = await vite.ssrLoadModule("/scripts/print-kit/index.ts");
    const sheets = allSheets();

    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });

    browser = await launchBrowser();
    const page = await browser.newPage();

    for (const sheet of sheets) {
      await page.setContent(sheet.html, { waitUntil: "load" });
      await assertFontsLoaded(page, sheet.name);
      await assertWithinPrintableArea(page, sheet.name);
      await page.pdf({
        path: resolve(outDir, `${sheet.name}.pdf`),
        preferCSSPageSize: true,
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      });
    }
    return sheets.map((s) => s.name);
  } finally {
    if (browser) await browser.close();
    await vite.close();
  }
}

const isEntry = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isEntry) {
  const names = await generatePrintKit();
  console.log(`Generated ${names.length} sheets in ${OUT_DIR}`);
}
