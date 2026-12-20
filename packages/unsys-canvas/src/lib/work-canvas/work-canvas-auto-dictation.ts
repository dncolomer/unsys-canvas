/**
 * Auto-dictation merge: finalized speech inserts at the caret without
 * overwriting concurrent typing. Interim text is overlay-only.
 */
export const UNSYS_CANVAS_AUTO_DICTATION_STORAGE_KEY = "unsys-canvas.autoDictation";
export const UNSYS_CANVAS_AUTO_DICTATION_LABEL = "Auto-dictation";
export const UNSYS_CANVAS_AUTO_DICTATION_LISTENING = "Listening";
export const UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED = "Dictation is not available in this browser";
export const UNSYS_CANVAS_AUTO_DICTATION_DENIED = "Microphone access is off";

export type UnsysCanvasDictationField = {
  value: string;
  cursor: number;
};

export type UnsysCanvasDictationMergeState = {
  lastFinal: string;
};

export function readUnsysCanvasAutoDictation(
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return true;
  try {
    const raw = store.getItem(UNSYS_CANVAS_AUTO_DICTATION_STORAGE_KEY);
    if (raw == null) return true;
    return raw !== "0" && raw !== "false";
  } catch {
    return true;
  }
}

export function writeUnsysCanvasAutoDictation(
  value: boolean,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(UNSYS_CANVAS_AUTO_DICTATION_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Quota / private mode.
  }
}

function clampCursor(value: string, cursor: number): number {
  if (!Number.isFinite(cursor)) return value.length;
  return Math.max(0, Math.min(value.length, Math.round(cursor)));
}

function joinAtCursor(left: string, insert: string, right: string): string {
  const chunk = String(insert || "").replace(/\s+/g, " ").trim();
  if (!chunk) return `${left}${right}`;
  const needLeft = Boolean(left) && !/\s$/.test(left) && !/^[,.;:!?)]/.test(chunk);
  const needRight = Boolean(right) && !/^\s/.test(right) && !/[\s([`'"]$/.test(chunk);
  const mid = `${needLeft ? " " : ""}${chunk}${needRight ? " " : ""}`;
  return `${left}${mid}${right}`;
}

/** Insert a finalized speech chunk at the caret. */
export function insertUnsysCanvasDictationFinal(
  field: UnsysCanvasDictationField,
  chunk: string,
): UnsysCanvasDictationField {
  const value = String(field.value ?? "");
  const cursor = clampCursor(value, field.cursor);
  const insert = String(chunk || "").replace(/\s+/g, " ").trim();
  if (!insert) return { value, cursor };
  const next = joinAtCursor(value.slice(0, cursor), insert, value.slice(cursor));
  return { value: next, cursor: cursor + (next.length - value.length) };
}

/** New finalized speech since the last applied transcript. */
export function unsysCanvasDictationFinalDelta(
  previousFinal: string,
  nextFinal: string,
): string {
  const prev = String(previousFinal || "").replace(/\s+/g, " ").trim();
  const next = String(nextFinal || "").replace(/\s+/g, " ").trim();
  if (!next) return "";
  if (!prev) return next;
  if (next === prev) return "";
  if (next.startsWith(prev)) return next.slice(prev.length).trim();
  if (prev.startsWith(next)) return "";
  return next;
}

export function applyUnsysCanvasDictationSpeech(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
  nextFinal: string,
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState; inserted: string } {
  const inserted = unsysCanvasDictationFinalDelta(state.lastFinal, nextFinal);
  const nextField = insertUnsysCanvasDictationFinal(field, inserted);
  return {
    field: nextField,
    state: { lastFinal: String(nextFinal || "").replace(/\s+/g, " ").trim() },
    inserted,
  };
}

export function applyUnsysCanvasDictationTyping(
  field: UnsysCanvasDictationField,
  typedValue: string,
  typedCursor: number,
): UnsysCanvasDictationField {
  return {
    value: String(typedValue ?? ""),
    cursor: clampCursor(String(typedValue ?? ""), typedCursor),
  };
}

export function setNativeTextareaValue(
  field: HTMLTextAreaElement | HTMLInputElement,
  value: string,
  cursor: number,
): void {
  const proto =
    field instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  if (desc?.set) desc.set.call(field, value);
  else field.value = value;
  const at = clampCursor(value, cursor);
  try {
    field.setSelectionRange(at, at);
  } catch {
    /* some inputs reject selection */
  }
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
