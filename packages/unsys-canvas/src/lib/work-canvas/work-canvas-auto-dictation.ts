/**
 * Auto-dictation merge: speech writes into the focused text editor at the
 * caret. Interim lives in that same field, bounded so typing is kept.
 */
export const UNSYS_CANVAS_AUTO_DICTATION_STORAGE_KEY = "unsys-canvas.autoDictation";
export const UNSYS_CANVAS_AUTO_DICTATION_LABEL = "Auto-dictation";
export const UNSYS_CANVAS_AUTO_DICTATION_LISTENING = "Listening";
export const UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED = "Dictation is not available in this browser";
export const UNSYS_CANVAS_AUTO_DICTATION_DENIED = "Microphone access is off";
export const UNSYS_CANVAS_BOARD_TEXT_EDITOR = "textarea.excalidraw-wysiwyg";
export const UNSYS_CANVAS_PROMPT_INPUT = "[data-unsys-canvas-prompt-input]";

export type UnsysCanvasDictationField = {
  value: string;
  cursor: number;
};

export type UnsysCanvasDictationMergeState = {
  lastFinal: string;
  interim: string;
  interimAt: number | null;
};

export function emptyUnsysCanvasDictationMerge(): UnsysCanvasDictationMergeState {
  return { lastFinal: "", interim: "", interimAt: null };
}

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

export function unsysCanvasIsTypingHead(
  el: Element | null | undefined,
): el is HTMLTextAreaElement | HTMLInputElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement && el.matches(UNSYS_CANVAS_BOARD_TEXT_EDITOR)) {
    return true;
  }
  if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && (el.type === "text" || el.type === "search"))) {
    return Boolean(el.closest(UNSYS_CANVAS_PROMPT_INPUT) || el.matches(UNSYS_CANVAS_PROMPT_INPUT));
  }
  return false;
}

export function unsysCanvasActiveTypingHead(
  root?: ParentNode | null,
): HTMLTextAreaElement | HTMLInputElement | null {
  if (typeof document === "undefined") return null;
  const el = document.activeElement;
  if (!unsysCanvasIsTypingHead(el)) return null;
  if (root && !root.contains(el)) return null;
  return el;
}

/** Restart SpeechRecognition only while a typing head is still focused. */
export function unsysCanvasSpeechShouldRestart(
  shouldListen: boolean,
  typingHeadActive: boolean,
): boolean {
  return Boolean(shouldListen && typingHeadActive);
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

export function stripUnsysCanvasDictationInterim(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState } {
  const interim = String(state.interim || "");
  const at = state.interimAt;
  const value = String(field.value ?? "");
  if (!interim || at == null || at < 0 || at > value.length) {
    return { field, state: { ...state, interim: "", interimAt: null } };
  }
  if (value.slice(at, at + interim.length) !== interim) {
    return { field, state: { ...state, interim: "", interimAt: null } };
  }
  const nextValue = `${value.slice(0, at)}${value.slice(at + interim.length)}`;
  const cursor = clampCursor(nextValue, field.cursor > at ? field.cursor - interim.length : field.cursor);
  return {
    field: { value: nextValue, cursor },
    state: { ...state, interim: "", interimAt: null },
  };
}

/**
 * Keep every spoken character currently in the field. Used on blur / click-away
 * / tool switch so Excalidraw's wysiwyg submit reads the full dictated value.
 */
export function commitUnsysCanvasDictationInterim(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState; changed: boolean } {
  const value = String(field.value ?? "");
  const cursor = clampCursor(value, field.cursor);
  const interim = String(state.interim || "").trim();
  const lastFinal = String(state.lastFinal || "").trim();
  const nextFinal = [lastFinal, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return {
    field: { value, cursor },
    state: { lastFinal: nextFinal, interim: "", interimAt: null },
    changed: false,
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

export function applyUnsysCanvasDictationSpeech(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
  nextFinal: string,
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState; inserted: string } {
  const cleared = stripUnsysCanvasDictationInterim(field, state);
  const inserted = unsysCanvasDictationFinalDelta(cleared.state.lastFinal, nextFinal);
  const nextField = insertUnsysCanvasDictationFinal(cleared.field, inserted);
  return {
    field: nextField,
    state: {
      lastFinal: String(nextFinal || "").replace(/\s+/g, " ").trim(),
      interim: "",
      interimAt: null,
    },
    inserted,
  };
}

/** Replace the bounded interim span in the focused field. Empty interim removes it. */
export function applyUnsysCanvasDictationInterim(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
  nextInterim: string,
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState } {
  const cleared = stripUnsysCanvasDictationInterim(field, state);
  const chunk = String(nextInterim || "").replace(/\s+/g, " ").trim();
  if (!chunk) return cleared;
  const cursor = clampCursor(cleared.field.value, cleared.field.cursor);
  const left = cleared.field.value.slice(0, cursor);
  const right = cleared.field.value.slice(cursor);
  const needLeft = Boolean(left) && !/\s$/.test(left) && !/^[,.;:!?)]/.test(chunk);
  const prefix = needLeft ? " " : "";
  const inserted = `${prefix}${chunk}`;
  const value = `${left}${inserted}${right}`;
  const at = left.length + prefix.length;
  return {
    field: { value, cursor: at + chunk.length },
    state: { ...cleared.state, interim: chunk, interimAt: at },
  };
}

export function applyUnsysCanvasDictationResult(
  field: UnsysCanvasDictationField,
  state: UnsysCanvasDictationMergeState,
  next: { final: string; interim: string },
): { field: UnsysCanvasDictationField; state: UnsysCanvasDictationMergeState; inserted: string } {
  const spoken = applyUnsysCanvasDictationSpeech(field, state, next.final);
  const withInterim = applyUnsysCanvasDictationInterim(spoken.field, spoken.state, next.interim);
  return { ...withInterim, inserted: spoken.inserted };
}

export type UnsysCanvasDictationSession = {
  listening: boolean;
  field: UnsysCanvasDictationField | null;
  merge: UnsysCanvasDictationMergeState;
};

export type UnsysCanvasDictationSessionEvent =
  | { type: "focus"; field: UnsysCanvasDictationField }
  | { type: "type"; value: string; cursor: number }
  | { type: "speech"; final: string; interim: string }
  | { type: "blur" }
  | { type: "editor-gone" }
  | { type: "tool-change" };

export function emptyUnsysCanvasDictationSession(): UnsysCanvasDictationSession {
  return { listening: false, field: null, merge: emptyUnsysCanvasDictationMerge() };
}

export function reduceUnsysCanvasDictation(
  session: UnsysCanvasDictationSession,
  event: UnsysCanvasDictationSessionEvent,
): UnsysCanvasDictationSession {
  if (event.type === "focus") {
    return {
      listening: true,
      field: event.field,
      merge: emptyUnsysCanvasDictationMerge(),
    };
  }
  if (event.type === "blur" || event.type === "editor-gone" || event.type === "tool-change") {
    if (!session.listening && !session.field) return session;
    const committed = session.field
      ? commitUnsysCanvasDictationInterim(session.field, session.merge)
      : { field: session.field, state: emptyUnsysCanvasDictationMerge() };
    return {
      listening: false,
      field: committed.field,
      merge: emptyUnsysCanvasDictationMerge(),
    };
  }
  if (!session.listening || !session.field) return session;
  if (event.type === "type") {
    return {
      ...session,
      field: applyUnsysCanvasDictationTyping(session.field, event.value, event.cursor),
      merge: { ...session.merge, interim: "", interimAt: null },
    };
  }
  const applied = applyUnsysCanvasDictationResult(session.field, session.merge, {
    final: event.final,
    interim: event.interim,
  });
  return { ...session, field: applied.field, merge: applied.state };
}

export type UnsysCanvasDictationEditor = {
  value: string;
  selectionStart?: number | null;
  setSelectionRange?: (start: number, end: number) => void;
  dispatchEvent: (event: Event) => boolean;
};

/** Excalidraw listens on `textarea.oninput` and submits `editable.value` on blur. */
export function createUnsysCanvasEditorInputEvent(): Event {
  if (typeof InputEvent === "function") {
    try {
      return new InputEvent("input", { bubbles: true, cancelable: false, inputType: "insertText" });
    } catch {
      /* older runtimes reject InputEventInit.inputType */
    }
  }
  if (typeof Event === "function") return new Event("input", { bubbles: true });
  return { type: "input", bubbles: true } as Event;
}

function assignEditorValue(field: UnsysCanvasDictationEditor, value: string): void {
  if (typeof HTMLTextAreaElement !== "undefined" && field instanceof HTMLTextAreaElement) {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value");
    if (desc?.set) desc.set.call(field, value);
    else field.value = value;
    return;
  }
  if (typeof HTMLInputElement !== "undefined" && field instanceof HTMLInputElement) {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
    if (desc?.set) desc.set.call(field, value);
    else field.value = value;
    return;
  }
  field.value = value;
}

export function writeUnsysCanvasDictationEditor(
  field: UnsysCanvasDictationEditor,
  next: UnsysCanvasDictationField,
): Event {
  const value = String(next.value ?? "");
  const cursor = clampCursor(value, next.cursor);
  assignEditorValue(field, value);
  try {
    field.setSelectionRange?.(cursor, cursor);
  } catch {
    /* some inputs reject selection */
  }
  const event = createUnsysCanvasEditorInputEvent();
  field.dispatchEvent(event);
  return event;
}

export function setNativeTextareaValue(
  field: HTMLTextAreaElement | HTMLInputElement,
  value: string,
  cursor: number,
): void {
  writeUnsysCanvasDictationEditor(field, { value, cursor });
}
