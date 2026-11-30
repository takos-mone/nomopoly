/**
 * 刷る前に必要な素材(絵柄のSVGなど)が揃っているかを確かめる。
 * 欠けたまま黙って出力すると、空白のマスがそのまま紙になる。必ずここで止める。
 */
/// <reference types="node" />
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** 素材の既定の置き場所: app/print-assets */
export const DEFAULT_ASSET_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../print-assets");

export class MissingAssetError extends Error {
  readonly searchedPath: string;

  constructor(searchedPath: string) {
    super(`素材が見つかりません: ${searchedPath}`);
    this.searchedPath = searchedPath;
    this.name = "MissingAssetError";
  }
}

/** root 配下の relativePath を探し、あれば絶対パスを返す。無ければ MissingAssetError */
export function requireAsset(relativePath: string, root: string = DEFAULT_ASSET_ROOT): string {
  const absolute = join(root, relativePath);
  if (!existsSync(absolute)) throw new MissingAssetError(absolute);
  return absolute;
}
