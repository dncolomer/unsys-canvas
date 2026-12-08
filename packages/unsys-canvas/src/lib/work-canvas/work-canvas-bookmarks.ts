/**
 * Named views (scroll + zoom, optional focus element) stored on the scene
 * so they save with the board. Slots 1–9; jump-back remembers the last view.
 */
import { unsysCanvasZoomValue, type UnsysCanvasViewportAppState } from "@/lib/work-canvas/work-canvas-chrome";
import { asRecord, type UnsysCanvasAppState, type UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY = "unsysCanvasBookmarks";
export const UNSYS_CANVAS_BOOKMARK_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type UnsysCanvasBookmarkSlot = (typeof UNSYS_CANVAS_BOOKMARK_SLOTS)[number];

export type UnsysCanvasBookmark = {
  id: string;
  slot: UnsysCanvasBookmarkSlot;
  name: string;
  scrollX: number;
  scrollY: number;
  zoom: number;
  elementId?: string;
  frameId?: string;
};

export type UnsysCanvasBookmarkJumpFrom = {
  scrollX: number;
  scrollY: number;
  zoom: number;
};

export type UnsysCanvasBookmarksState = {
  items: UnsysCanvasBookmark[];
  lastView: UnsysCanvasBookmarkJumpFrom | null;
};

function finite(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asSlot(value: unknown): UnsysCanvasBookmarkSlot | null {
  const n = Number(value);
  return UNSYS_CANVAS_BOOKMARK_SLOTS.includes(n as UnsysCanvasBookmarkSlot)
    ? (n as UnsysCanvasBookmarkSlot)
    : null;
}

export function emptyUnsysCanvasBookmarksState(): UnsysCanvasBookmarksState {
  return { items: [], lastView: null };
}

function parseBookmark(raw: unknown): UnsysCanvasBookmark | null {
  const rec = asRecord(raw);
  const slot = asSlot(rec.slot);
  const id = String(rec.id || "").trim();
  if (!slot || !id) return null;
  const name = String(rec.name || "").trim() || String(slot);
  const bookmark: UnsysCanvasBookmark = {
    id,
    slot,
    name,
    scrollX: finite(rec.scrollX),
    scrollY: finite(rec.scrollY),
    zoom: finite(rec.zoom, 1) || 1,
  };
  const elementId = String(rec.elementId || "").trim();
  const frameId = String(rec.frameId || "").trim();
  if (elementId) bookmark.elementId = elementId;
  if (frameId) bookmark.frameId = frameId;
  return bookmark;
}

function parseLastView(raw: unknown): UnsysCanvasBookmarkJumpFrom | null {
  const rec = asRecord(raw);
  if (!rec || (!("scrollX" in rec) && !("zoom" in rec))) return null;
  return {
    scrollX: finite(rec.scrollX),
    scrollY: finite(rec.scrollY),
    zoom: finite(rec.zoom, 1) || 1,
  };
}

export function readUnsysCanvasBookmarks(
  appState: UnsysCanvasAppState | null | undefined,
): UnsysCanvasBookmarksState {
  const rec = asRecord(asRecord(appState)[UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]);
  const items = Array.isArray(rec.items)
    ? rec.items.map(parseBookmark).filter((row): row is UnsysCanvasBookmark => Boolean(row))
    : [];
  const bySlot = new Map<number, UnsysCanvasBookmark>();
  for (const item of items) bySlot.set(item.slot, item);
  return {
    items: [...bySlot.values()].sort((a, b) => a.slot - b.slot),
    lastView: parseLastView(rec.lastView),
  };
}

export function writeUnsysCanvasBookmarks(
  appState: UnsysCanvasAppState | null | undefined,
  state: UnsysCanvasBookmarksState,
): UnsysCanvasAppState {
  return {
    ...asRecord(appState),
    [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: {
      items: state.items,
      lastView: state.lastView,
    },
  };
}

/** Device-local bookmark copies, one key per board. Jump-back stays in memory. */
export const UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX = "unsys-canvas.bookmarks.";

export type UnsysCanvasBookmarkStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function unsysCanvasBookmarkBoardIdentity(input: {
  id?: string | null;
  hash?: string | null;
}): string | null {
  const id = String(input.id || "").trim();
  if (id) return id;
  const hash = String(input.hash || "")
    .trim()
    .replace(/^#/, "");
  return hash || null;
}

export function unsysCanvasBookmarksStorageKey(boardIdentity: string | null | undefined): string | null {
  const id = String(boardIdentity || "").trim();
  if (!id) return null;
  return `${UNSYS_CANVAS_BOOKMARKS_STORAGE_PREFIX}${id}`;
}

export function windowUnsysCanvasBookmarkStorage(): UnsysCanvasBookmarkStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parseStoredUnsysCanvasBookmarks(raw: string | null | undefined): UnsysCanvasBookmark[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    const rec = asRecord(parsed);
    const items = Array.isArray(parsed) ? parsed : rec.items;
    return readUnsysCanvasBookmarks({
      [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: { items: Array.isArray(items) ? items : [] },
    }).items;
  } catch {
    return [];
  }
}

/** Merge by slot. Prefer a non-empty copy; when both exist, stored (localStorage) wins. */
export function mergeUnsysCanvasBookmarkItems(
  appStateItems: readonly UnsysCanvasBookmark[],
  storedItems: readonly UnsysCanvasBookmark[],
): UnsysCanvasBookmark[] {
  if (!storedItems.length) {
    return [...appStateItems].sort((a, b) => a.slot - b.slot);
  }
  if (!appStateItems.length) {
    return [...storedItems].sort((a, b) => a.slot - b.slot);
  }
  const bySlot = new Map<number, UnsysCanvasBookmark>();
  for (const item of appStateItems) bySlot.set(item.slot, item);
  for (const item of storedItems) bySlot.set(item.slot, item);
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

export function hydrateUnsysCanvasBookmarks(input: {
  appState?: UnsysCanvasAppState | null;
  storedItems?: readonly UnsysCanvasBookmark[] | null;
}): UnsysCanvasBookmarksState {
  const fromScene = readUnsysCanvasBookmarks(input.appState);
  return {
    items: mergeUnsysCanvasBookmarkItems(fromScene.items, input.storedItems ?? []),
    lastView: null,
  };
}

export function readStoredUnsysCanvasBookmarks(
  boardIdentity: string | null | undefined,
  storage: UnsysCanvasBookmarkStorage | null = windowUnsysCanvasBookmarkStorage(),
): UnsysCanvasBookmark[] {
  const key = unsysCanvasBookmarksStorageKey(boardIdentity);
  if (!storage || !key) return [];
  try {
    return parseStoredUnsysCanvasBookmarks(storage.getItem(key));
  } catch {
    return [];
  }
}

export function writeStoredUnsysCanvasBookmarks(
  boardIdentity: string | null | undefined,
  items: readonly UnsysCanvasBookmark[],
  storage: UnsysCanvasBookmarkStorage | null = windowUnsysCanvasBookmarkStorage(),
): boolean {
  const key = unsysCanvasBookmarksStorageKey(boardIdentity);
  if (!storage || !key) return false;
  try {
    const persistable = parseStoredUnsysCanvasBookmarks(JSON.stringify({ items }));
    if (!persistable.length) {
      storage.removeItem(key);
      return true;
    }
    storage.setItem(key, JSON.stringify({ items: persistable }));
    return true;
  } catch {
    return false;
  }
}

export function deleteStoredUnsysCanvasBookmarks(
  boardIdentity: string | null | undefined,
  storage: UnsysCanvasBookmarkStorage | null = windowUnsysCanvasBookmarkStorage(),
): void {
  const key = unsysCanvasBookmarksStorageKey(boardIdentity);
  if (!storage || !key) return;
  try {
    storage.removeItem(key);
  } catch {
    /* private mode / quota */
  }
}

export function copyStoredUnsysCanvasBookmarks(
  fromIdentity: string | null | undefined,
  toIdentity: string | null | undefined,
  storage: UnsysCanvasBookmarkStorage | null = windowUnsysCanvasBookmarkStorage(),
): boolean {
  const from = String(fromIdentity || "").trim();
  const to = String(toIdentity || "").trim();
  if (!from || !to || from === to) return false;
  const items = readStoredUnsysCanvasBookmarks(from, storage);
  if (!items.length) return false;
  return writeStoredUnsysCanvasBookmarks(to, items, storage);
}

export function mergeUnsysCanvasBookmarksIntoScene(
  scene: UnsysCanvasScene,
  state: UnsysCanvasBookmarksState,
): UnsysCanvasScene {
  return {
    ...scene,
    appState: writeUnsysCanvasBookmarks(scene.appState, state),
  };
}

export function unsysCanvasViewportSnapshot(
  appState: UnsysCanvasViewportAppState | UnsysCanvasAppState | null | undefined,
): UnsysCanvasBookmarkJumpFrom {
  const rec = asRecord(appState);
  return {
    scrollX: finite(rec.scrollX),
    scrollY: finite(rec.scrollY),
    zoom: unsysCanvasZoomValue(rec),
  };
}

export function unsysCanvasViewportSceneRect(
  appState: UnsysCanvasViewportAppState | UnsysCanvasAppState | null | undefined,
): { x: number; y: number; width: number; height: number } | null {
  const rec = asRecord(appState);
  const width = finite(rec.width);
  const height = finite(rec.height);
  const zoom = unsysCanvasZoomValue(rec);
  if (width <= 0 || height <= 0 || zoom <= 0) return null;
  const offsetLeft = finite(rec.offsetLeft);
  const offsetTop = finite(rec.offsetTop);
  const scrollX = finite(rec.scrollX);
  const scrollY = finite(rec.scrollY);
  return {
    x: (0 - offsetLeft) / zoom - scrollX,
    y: (0 - offsetTop) / zoom - scrollY,
    width: width / zoom,
    height: height / zoom,
  };
}

function nextBookmarkId(slot: UnsysCanvasBookmarkSlot): string {
  return `bm-${slot}-${Date.now().toString(36)}`;
}

export function saveUnsysCanvasBookmark(
  state: UnsysCanvasBookmarksState,
  input: {
    slot: UnsysCanvasBookmarkSlot;
    view: UnsysCanvasBookmarkJumpFrom;
    name?: string | null;
    elementId?: string | null;
    frameId?: string | null;
  },
): { state: UnsysCanvasBookmarksState; bookmark: UnsysCanvasBookmark } {
  const name = String(input.name || "").trim() || String(input.slot);
  const existing = state.items.find((row) => row.slot === input.slot);
  const bookmark: UnsysCanvasBookmark = {
    id: existing?.id ?? nextBookmarkId(input.slot),
    slot: input.slot,
    name,
    scrollX: input.view.scrollX,
    scrollY: input.view.scrollY,
    zoom: input.view.zoom || 1,
  };
  const elementId = String(input.elementId || "").trim();
  const frameId = String(input.frameId || "").trim();
  if (elementId) bookmark.elementId = elementId;
  if (frameId) bookmark.frameId = frameId;
  const items = [...state.items.filter((row) => row.slot !== input.slot), bookmark].sort(
    (a, b) => a.slot - b.slot,
  );
  return { state: { ...state, items }, bookmark };
}

/** Lowest unused slot 1-9, or null when all nine are taken. */
export function nextFreeUnsysCanvasBookmarkSlot(
  state: UnsysCanvasBookmarksState,
): UnsysCanvasBookmarkSlot | null {
  const taken = new Set(state.items.map((row) => row.slot));
  return UNSYS_CANVAS_BOOKMARK_SLOTS.find((n) => !taken.has(n)) ?? null;
}

export function renameUnsysCanvasBookmark(
  state: UnsysCanvasBookmarksState,
  slot: number,
  name: string,
): UnsysCanvasBookmarksState {
  const next = String(name || "").trim();
  return {
    ...state,
    items: state.items.map((row) => (row.slot === slot ? { ...row, name: next || String(row.slot) } : row)),
  };
}

export function deleteUnsysCanvasBookmark(
  state: UnsysCanvasBookmarksState,
  slot: number,
): UnsysCanvasBookmarksState {
  return { ...state, items: state.items.filter((row) => row.slot !== slot) };
}

export function unsysCanvasBookmarkShortcutLabels(slot: number): { jump: string; save: string } {
  return { jump: `Alt+${slot}`, save: `Alt+Shift+${slot}` };
}

export function unsysCanvasBookmarkBySlot(
  state: UnsysCanvasBookmarksState,
  slot: number,
): UnsysCanvasBookmark | null {
  return state.items.find((row) => row.slot === slot) ?? null;
}

/** Remember where we were, then point at the bookmark. */
export function jumpUnsysCanvasBookmark(
  state: UnsysCanvasBookmarksState,
  bookmark: UnsysCanvasBookmark,
  from: UnsysCanvasBookmarkJumpFrom,
): UnsysCanvasBookmarksState {
  return { ...state, lastView: from };
}

export function jumpBackUnsysCanvasBookmark(
  state: UnsysCanvasBookmarksState,
  from: UnsysCanvasBookmarkJumpFrom,
): { state: UnsysCanvasBookmarksState; target: UnsysCanvasBookmarkJumpFrom } | null {
  const target = state.lastView;
  if (!target) return null;
  return { state: { ...state, lastView: from }, target };
}

/**
 * Bookmark shortcuts need Alt (Option on macOS): Alt+1..9 jumps, Alt+Shift+1..9 saves, Alt+0 jumps back.
 * Plain digits (and Shift+digit) belong to Excalidraw's tool switching and are never matched.
 * Matches on `event.code`, because Alt+digit produces special characters in `event.key` on macOS.
 */
export function unsysCanvasBookmarkDigitFromEvent(event: {
  code?: string;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
}): { slot: UnsysCanvasBookmarkSlot | 0; shift: boolean } | null {
  if (!event.altKey || event.metaKey || event.ctrlKey) return null;
  const match = /^Digit([0-9])$/.exec(String(event.code || ""));
  if (!match) return null;
  const digit = Number(match[1]);
  if (digit === 0) return { slot: 0, shift: Boolean(event.shiftKey) };
  return { slot: digit as UnsysCanvasBookmarkSlot, shift: Boolean(event.shiftKey) };
}

export type UnsysCanvasBookmarkKeyAction =
  | { kind: "save"; slot: UnsysCanvasBookmarkSlot }
  | { kind: "jump"; slot: UnsysCanvasBookmarkSlot }
  | { kind: "back" };

/** True when the key event comes from a text field, so shortcuts must stay out of the way. */
export function unsysCanvasBookmarkKeyTargetIsTyping(
  target: { tagName?: string; isContentEditable?: boolean } | null | undefined,
): boolean {
  const tag = String(target?.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
}

/** Decide what a keydown means for bookmarks; null means leave the event alone. */
export function unsysCanvasBookmarkKeyAction(
  event: Parameters<typeof unsysCanvasBookmarkDigitFromEvent>[0] & { isComposing?: boolean },
  target?: { tagName?: string; isContentEditable?: boolean } | null,
): UnsysCanvasBookmarkKeyAction | null {
  if (event.isComposing) return null;
  if (unsysCanvasBookmarkKeyTargetIsTyping(target)) return null;
  const digit = unsysCanvasBookmarkDigitFromEvent(event);
  if (!digit) return null;
  if (digit.slot === 0) return { kind: "back" };
  return digit.shift ? { kind: "save", slot: digit.slot } : { kind: "jump", slot: digit.slot };
}
