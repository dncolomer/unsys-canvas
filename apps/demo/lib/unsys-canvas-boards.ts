/**
 * Shipped Unsys Canvas boards for the directory (GitHub Pages catalog).
 *
 * The canvas saves the open board on this device by itself (board chip, top
 * right). That does not replace this catalog. To ship a board with the app, paste a `#tc1…`
 * hash into a new entry here. Newest catalog boards go at the top.
 * Keep API keys out of hashes and out of this file.
 *
 * Delete in the directory removes a local snapshot, or hides a catalog board
 * on this device so it does not come back after reload.
 */
import { publicBasePath } from "@/lib/public-path";

export type UnsysCanvasBoardOrigin = "catalog" | "local";

export type UnsysCanvasBoard = {
  id: string;
  title: string;
  added: string;
  note?: string;
  /** Hash fragment without `#`, starting with `tc1.` */
  hash: string;
  origin?: UnsysCanvasBoardOrigin;
};

export function unsysCanvasBoardHash(raw: string): string {
  const value = String(raw || "").trim();
  const fromUrl = value.indexOf("#");
  const fragment = fromUrl >= 0 ? value.slice(fromUrl + 1) : value.replace(/^#/, "");
  return fragment.trim();
}

export function unsysCanvasBoardHref(hash: string): string {
  const fragment = unsysCanvasBoardHash(hash);
  const base = publicBasePath();
  return `${base}/board/#${fragment}`;
}

export function unsysCanvasBlankBoardHref(): string {
  return `${publicBasePath()}/board/`;
}

export function unsysCanvasDirectoryHref(): string {
  const base = publicBasePath();
  return base ? `${base}/` : "/";
}

export const UNSYS_CANVAS_BOARDS: readonly UnsysCanvasBoard[] = [];
