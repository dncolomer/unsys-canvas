import {
  clampUnsysCanvasThinkingMode,
  isUnsysCanvasThinkingModeId,
  UNSYS_CANVAS_DEFAULT_THINKING_MODE,
  UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY,
  type UnsysCanvasThinkingModeId,
} from "@/lib/thinking-mode/types";

export function readUnsysCanvasThinkingMode(
  storage?: Pick<Storage, "getItem"> | null,
  key: string = UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY,
  available: readonly UnsysCanvasThinkingModeId[] = [],
): UnsysCanvasThinkingModeId {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) {
    return available.length
      ? clampUnsysCanvasThinkingMode(UNSYS_CANVAS_DEFAULT_THINKING_MODE, available)
      : UNSYS_CANVAS_DEFAULT_THINKING_MODE;
  }
  try {
    const raw = String(store.getItem(key) || "").trim();
    if (!isUnsysCanvasThinkingModeId(raw)) {
      return available.length
        ? clampUnsysCanvasThinkingMode(UNSYS_CANVAS_DEFAULT_THINKING_MODE, available)
        : UNSYS_CANVAS_DEFAULT_THINKING_MODE;
    }
    return available.length ? clampUnsysCanvasThinkingMode(raw, available) : raw;
  } catch {
    return UNSYS_CANVAS_DEFAULT_THINKING_MODE;
  }
}

export function writeUnsysCanvasThinkingMode(
  mode: UnsysCanvasThinkingModeId,
  storage?: Pick<Storage, "setItem"> | null,
  key: string = UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY,
): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(key, mode);
  } catch {
    /* quota / private mode */
  }
}
