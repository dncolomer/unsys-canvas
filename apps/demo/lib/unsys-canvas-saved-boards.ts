/**
 * Device-local saved boards. Live editing still lives in the URL hash;
 * this store is only the durable copies the directory list can show.
 */
import {
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHash,
  unsysCanvasBoardHref,
  type UnsysCanvasBoard,
} from "@/lib/unsys-canvas-boards";
import {
  copyStoredUnsysCanvasBookmarks,
  deleteStoredUnsysCanvasBookmarks,
  UNSYS_CANVAS_HASH_PREFIX,
  type UnsysCanvasBookmarkStorage,
} from "unsys-canvas/core";

export const UNSYS_CANVAS_SAVED_BOARDS_STORAGE = "unsys-canvas.savedBoards";
export const UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE = "unsys-canvas.hiddenCatalogBoards";

export type UnsysCanvasBoardStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function asBookmarkStorage(
  storage: UnsysCanvasBoardStorage | null,
): UnsysCanvasBookmarkStorage | null {
  if (!storage) return null;
  return {
    getItem: (key) => storage.getItem(key),
    setItem: (key, value) => storage.setItem(key, value),
    removeItem: (key) => storage.removeItem(key),
  };
}

function forgetBoardBookmarks(
  board: { id?: string | null; hash?: string | null },
  storage: UnsysCanvasBoardStorage | null,
): void {
  const bookmarks = asBookmarkStorage(storage);
  deleteStoredUnsysCanvasBookmarks(board.id, bookmarks);
  deleteStoredUnsysCanvasBookmarks(board.hash, bookmarks);
}

export type SaveUnsysCanvasBoardReason =
  | "empty-hash"
  | "invalid-hash"
  | "quota"
  | "unavailable";

export type SaveUnsysCanvasBoardResult =
  | { ok: true; board: UnsysCanvasBoard; boards: UnsysCanvasBoard[] }
  | { ok: false; reason: SaveUnsysCanvasBoardReason };

type UnsysCanvasBoardTextSource = {
  elements?: Array<{
    type?: string;
    isDeleted?: boolean;
    text?: unknown;
    originalText?: unknown;
  }>;
};

export function unsysCanvasBoardAddedStamp(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function firstUnsysCanvasBoardText(
  scene: UnsysCanvasBoardTextSource | null | undefined,
): string {
  const elements = scene?.elements;
  if (!Array.isArray(elements)) return "";
  for (const el of elements) {
    if (!el || el.type !== "text" || el.isDeleted) continue;
    const text = String(el.text || el.originalText || "")
      .trim()
      .replace(/\s+/g, " ");
    if (text) return text;
  }
  return "";
}

export function defaultUnsysCanvasBoardTitle(input?: {
  text?: string;
  now?: Date;
}): string {
  const text = String(input?.text || "").trim();
  if (text) return text.slice(0, 60);
  return `Board ${unsysCanvasBoardAddedStamp(input?.now).slice(0, 10)}`;
}

export function parseSavedUnsysCanvasBoards(raw: string | null | undefined): UnsysCanvasBoard[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const boards: UnsysCanvasBoard[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const board = coerceSavedBoard(item);
      if (!board) continue;
      if (seen.has(board.id)) continue;
      seen.add(board.id);
      boards.push(board);
    }
    return boards;
  } catch {
    return [];
  }
}

export function parseHiddenCatalogBoardIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const id = String(item || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    return ids;
  } catch {
    return [];
  }
}

export function readHiddenCatalogBoardIds(
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): string[] {
  if (!storage) return [];
  try {
    return parseHiddenCatalogBoardIds(storage.getItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE));
  } catch {
    return [];
  }
}

function writeHiddenCatalogBoardIds(
  ids: readonly string[],
  storage: UnsysCanvasBoardStorage,
): boolean {
  try {
    storage.setItem(UNSYS_CANVAS_HIDDEN_CATALOG_BOARDS_STORAGE, JSON.stringify([...ids]));
    return true;
  } catch {
    return false;
  }
}

export function hideCatalogUnsysCanvasBoardIds(
  catalog: readonly UnsysCanvasBoard[],
  match: { ids?: readonly string[]; hashes?: readonly string[] },
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): { ok: true; hiddenIds: string[] } | { ok: false; reason: "unavailable" | "quota" | "missing" } {
  if (!storage) return { ok: false, reason: "unavailable" };
  const hideIds = new Set((match.ids ?? []).map((id) => String(id || "").trim()).filter(Boolean));
  const hideHashes = new Set(
    (match.hashes ?? []).map((hash) => unsysCanvasBoardHash(hash)).filter(Boolean),
  );
  const extra = catalog
    .filter((board) => hideIds.has(board.id) || hideHashes.has(unsysCanvasBoardHash(board.hash)))
    .map((board) => board.id);
  if (!extra.length) return { ok: false, reason: "missing" };
  const hiddenIds = [...readHiddenCatalogBoardIds(storage)];
  const seen = new Set(hiddenIds);
  for (const id of extra) {
    if (seen.has(id)) continue;
    seen.add(id);
    hiddenIds.push(id);
  }
  if (!writeHiddenCatalogBoardIds(hiddenIds, storage)) return { ok: false, reason: "quota" };
  return { ok: true, hiddenIds };
}

export function mergeUnsysCanvasBoards(
  catalog: readonly UnsysCanvasBoard[],
  saved: readonly UnsysCanvasBoard[],
  hiddenIds: readonly string[] = [],
): UnsysCanvasBoard[] {
  const out: UnsysCanvasBoard[] = [];
  const seen = new Set<string>();
  const hidden = new Set(
    hiddenIds.map((id) => String(id || "").trim()).filter(Boolean),
  );
  const push = (board: UnsysCanvasBoard, origin: UnsysCanvasBoard["origin"]) => {
    const hash = unsysCanvasBoardHash(board.hash);
    if (!hash || seen.has(hash)) return;
    seen.add(hash);
    out.push({ ...board, hash, origin: board.origin ?? origin });
  };
  for (const board of saved) push(board, "local");
  for (const board of catalog) {
    if (hidden.has(board.id)) continue;
    push(board, "catalog");
  }
  return out;
}

export function upsertSavedUnsysCanvasBoard(
  existing: readonly UnsysCanvasBoard[],
  input: { title: string; hash: string; note?: string; now?: Date; id?: string },
): SaveUnsysCanvasBoardResult {
  const hash = unsysCanvasBoardHash(input.hash);
  if (!hash) return { ok: false, reason: "empty-hash" };
  if (!hash.startsWith(UNSYS_CANVAS_HASH_PREFIX) || hash.length <= UNSYS_CANVAS_HASH_PREFIX.length) {
    return { ok: false, reason: "invalid-hash" };
  }
  const title = String(input.title || "").trim() || defaultUnsysCanvasBoardTitle({ now: input.now });
  const previous = existing.find((board) => unsysCanvasBoardHash(board.hash) === hash);
  const board: UnsysCanvasBoard = {
    id: input.id || previous?.id || newSavedBoardId(input.now),
    title,
    added: unsysCanvasBoardAddedStamp(input.now),
    note: input.note?.trim() || previous?.note || "Saved on this device.",
    hash,
    origin: "local",
  };
  const boards = [board, ...existing.filter((item) => unsysCanvasBoardHash(item.hash) !== hash)];
  return { ok: true, board, boards };
}

export function readSavedUnsysCanvasBoards(
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): UnsysCanvasBoard[] {
  if (!storage) return [];
  try {
    return parseSavedUnsysCanvasBoards(storage.getItem(UNSYS_CANVAS_SAVED_BOARDS_STORAGE));
  } catch {
    return [];
  }
}

export function saveUnsysCanvasBoard(
  input: { title: string; hash: string; note?: string; now?: Date },
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): SaveUnsysCanvasBoardResult {
  if (!storage) return { ok: false, reason: "unavailable" };
  const upserted = upsertSavedUnsysCanvasBoard(readSavedUnsysCanvasBoards(storage), input);
  if (!upserted.ok) return upserted;
  try {
    storage.setItem(UNSYS_CANVAS_SAVED_BOARDS_STORAGE, JSON.stringify(upserted.boards));
    return upserted;
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export type DeleteUnsysCanvasBoardReason = "missing" | "unavailable" | "quota";

export type DeleteUnsysCanvasBoardResult =
  | { ok: true; deleted: UnsysCanvasBoard; boards: UnsysCanvasBoard[] }
  | { ok: false; reason: DeleteUnsysCanvasBoardReason };

export function removeSavedUnsysCanvasBoard(
  existing: readonly UnsysCanvasBoard[],
  id: string,
): DeleteUnsysCanvasBoardResult {
  const key = String(id || "").trim();
  if (!key) return { ok: false, reason: "missing" };
  const deleted = existing.find((board) => board.id === key);
  if (!deleted) return { ok: false, reason: "missing" };
  return {
    ok: true,
    deleted,
    boards: existing.filter((board) => board.id !== key),
  };
}

export function deleteSavedUnsysCanvasBoard(
  id: string,
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
  catalog: readonly UnsysCanvasBoard[] = [],
): DeleteUnsysCanvasBoardResult {
  if (!storage) return { ok: false, reason: "unavailable" };
  const removed = removeSavedUnsysCanvasBoard(readSavedUnsysCanvasBoards(storage), id);
  if (removed.ok) {
    try {
      storage.setItem(UNSYS_CANVAS_SAVED_BOARDS_STORAGE, JSON.stringify(removed.boards));
    } catch {
      return { ok: false, reason: "quota" };
    }
    hideCatalogUnsysCanvasBoardIds(
      catalog,
      { ids: [removed.deleted.id], hashes: [removed.deleted.hash] },
      storage,
    );
    forgetBoardBookmarks(removed.deleted, storage);
    return removed;
  }
  const key = String(id || "").trim();
  const catalogBoard = catalog.find((board) => board.id === key);
  if (!catalogBoard) return { ok: false, reason: "missing" };
  const hidden = hideCatalogUnsysCanvasBoardIds(catalog, { ids: [catalogBoard.id] }, storage);
  if (!hidden.ok) return hidden;
  forgetBoardBookmarks(catalogBoard, storage);
  return {
    ok: true,
    deleted: { ...catalogBoard, origin: catalogBoard.origin ?? "catalog" },
    boards: readSavedUnsysCanvasBoards(storage),
  };
}

/** After deleting the open snapshot, open another saved board or a blank canvas. */
export function hrefAfterDeletingOpenBoard(input: {
  deletedHash: string;
  remaining: readonly UnsysCanvasBoard[];
  currentHash: string;
}): string | null {
  const deleted = unsysCanvasBoardHash(input.deletedHash);
  const current = unsysCanvasBoardHash(input.currentHash);
  if (!deleted || current !== deleted) return null;
  const next = input.remaining.find((board) => unsysCanvasBoardHash(board.hash) !== deleted);
  if (next) return unsysCanvasBoardHref(next.hash);
  return unsysCanvasBlankBoardHref();
}

export function confirmDeleteUnsysCanvasBoard(title: string): boolean {
  const name = String(title || "").trim() || "this board";
  if (typeof window === "undefined" || typeof window.confirm !== "function") return false;
  return window.confirm(`Delete "${name}"?`);
}

export function listUnsysCanvasDirectoryBoards(
  catalog: readonly UnsysCanvasBoard[],
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): UnsysCanvasBoard[] {
  return mergeUnsysCanvasBoards(
    catalog,
    readSavedUnsysCanvasBoards(storage),
    readHiddenCatalogBoardIds(storage),
  );
}

function coerceSavedBoard(item: unknown): UnsysCanvasBoard | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const rec = item as Record<string, unknown>;
  const hash = unsysCanvasBoardHash(String(rec.hash || ""));
  if (!hash.startsWith(UNSYS_CANVAS_HASH_PREFIX)) return null;
  const title = String(rec.title || "").trim();
  if (!title) return null;
  const id = String(rec.id || "").trim() || `local-${hash.slice(0, 24)}`;
  const added = String(rec.added || "").trim() || unsysCanvasBoardAddedStamp();
  const note = typeof rec.note === "string" && rec.note.trim() ? rec.note.trim() : undefined;
  return { id, title, added, note, hash, origin: "local" };
}

function newSavedBoardId(now = new Date()): string {
  return `local-${now.getTime().toString(36)}`;
}

function windowBoardStorage(): UnsysCanvasBoardStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/* ---------------- autosave: one living entry per board ---------------- */

export function findSavedUnsysCanvasBoardByHash(
  boards: readonly UnsysCanvasBoard[],
  hash: string,
): UnsysCanvasBoard | null {
  const key = unsysCanvasBoardHash(hash);
  if (!key) return null;
  return boards.find((board) => unsysCanvasBoardHash(board.hash) === key) ?? null;
}

export function writeSavedUnsysCanvasBoards(
  boards: readonly UnsysCanvasBoard[],
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(UNSYS_CANVAS_SAVED_BOARDS_STORAGE, JSON.stringify(boards));
    return true;
  } catch {
    return false;
  }
}

/**
 * Keep one entry per open board. With an `id` that already exists the entry gets
 * the new hash (and moves to the front); otherwise a new entry is created. The
 * title is kept unless one is passed.
 */
export function autosaveUnsysCanvasBoard(
  existing: readonly UnsysCanvasBoard[],
  input: { id?: string | null; hash: string; title?: string; now?: Date },
): SaveUnsysCanvasBoardResult {
  const hash = unsysCanvasBoardHash(input.hash);
  if (!hash) return { ok: false, reason: "empty-hash" };
  if (!hash.startsWith(UNSYS_CANVAS_HASH_PREFIX) || hash.length <= UNSYS_CANVAS_HASH_PREFIX.length) {
    return { ok: false, reason: "invalid-hash" };
  }
  const previous = input.id ? existing.find((board) => board.id === input.id) : undefined;
  const title =
    String(input.title || "").trim() ||
    previous?.title ||
    defaultUnsysCanvasBoardTitle({ now: input.now });
  const board: UnsysCanvasBoard = {
    id: previous?.id || input.id || newSavedBoardId(input.now),
    title,
    added: unsysCanvasBoardAddedStamp(input.now),
    note: previous?.note || "Saved on this device.",
    hash,
    origin: "local",
  };
  return { ok: true, board, boards: [board, ...existing.filter((item) => item.id !== board.id)] };
}

export function renameSavedUnsysCanvasBoard(
  existing: readonly UnsysCanvasBoard[],
  id: string,
  title: string,
): UnsysCanvasBoard[] | null {
  const name = String(title || "").trim();
  if (!name || !existing.some((board) => board.id === id)) return null;
  return existing.map((board) => (board.id === id ? { ...board, title: name.slice(0, 80) } : board));
}

/** A copy that starts from the same hash and gets its own id. */
export function duplicateSavedUnsysCanvasBoard(
  existing: readonly UnsysCanvasBoard[],
  id: string,
  now = new Date(),
  storage: UnsysCanvasBoardStorage | null = windowBoardStorage(),
): { board: UnsysCanvasBoard; boards: UnsysCanvasBoard[] } | null {
  const source = existing.find((board) => board.id === id);
  if (!source) return null;
  const board: UnsysCanvasBoard = {
    ...source,
    id: `${newSavedBoardId(now)}-copy`,
    title: `${source.title} copy`.slice(0, 80),
    added: unsysCanvasBoardAddedStamp(now),
    origin: "local",
  };
  copyStoredUnsysCanvasBookmarks(source.id, board.id, asBookmarkStorage(storage));
  return { board, boards: [board, ...existing] };
}
