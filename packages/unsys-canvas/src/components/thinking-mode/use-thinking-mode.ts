"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  clampUnsysCanvasThinkingMode,
  nextUnsysCanvasThinkingMode,
  resolveUnsysCanvasThinkingModes,
  unsysCanvasThinkingModeDefinition,
  unsysCanvasThinkingModeOverlays,
  unsysCanvasThinkingModeSwitcherVisible,
  UNSYS_CANVAS_DEFAULT_THINKING_MODE,
  UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY,
  type UnsysCanvasThinkingModeId,
  type UnsysCanvasThinkingModeProps,
} from "@/lib/thinking-mode/types";
import {
  readUnsysCanvasThinkingMode,
  writeUnsysCanvasThinkingMode,
} from "@/lib/thinking-mode/persist";

export function useUnsysCanvasThinkingMode(props: UnsysCanvasThinkingModeProps) {
  const available = useMemo(
    () =>
      resolveUnsysCanvasThinkingModes(props.availableThinkingModes ?? props.allowedModes),
    [props.allowedModes, props.availableThinkingModes],
  );
  const showSwitcher = unsysCanvasThinkingModeSwitcherVisible({
    showThinkingModeSwitcher: props.showThinkingModeSwitcher,
    showThinkingModeBadge: props.showThinkingModeBadge,
    availableThinkingModes: available,
  });
  const controlled = props.thinkingMode != null;
  const persist = props.persistThinkingMode !== false && !controlled;
  const storageKey = props.thinkingModeStorageKey || UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY;
  const fallback = clampUnsysCanvasThinkingMode(
    props.defaultThinkingMode ?? UNSYS_CANVAS_DEFAULT_THINKING_MODE,
    available,
  );
  const [internal, setInternal] = useState<UnsysCanvasThinkingModeId>(fallback);

  useEffect(() => {
    if (controlled || !persist) return;
    setInternal(readUnsysCanvasThinkingMode(undefined, storageKey, available));
  }, [available, controlled, persist, storageKey]);

  const mode = clampUnsysCanvasThinkingMode(
    controlled ? props.thinkingMode : internal,
    available,
  );
  const definition = unsysCanvasThinkingModeDefinition(mode);

  const setMode = useCallback(
    (next: UnsysCanvasThinkingModeId) => {
      const clamped = clampUnsysCanvasThinkingMode(next, available);
      if (!controlled) {
        setInternal(clamped);
        if (persist) writeUnsysCanvasThinkingMode(clamped, undefined, storageKey);
      }
      props.onThinkingModeChange?.(clamped);
    },
    [available, controlled, persist, props, storageKey],
  );

  const cycle = useCallback(() => {
    if (!showSwitcher) return;
    setMode(nextUnsysCanvasThinkingMode(mode, available));
  }, [available, mode, setMode, showSwitcher]);

  const overlays = unsysCanvasThinkingModeOverlays(mode);

  return {
    mode,
    definition,
    available,
    setMode,
    cycle,
    showSwitcher,
    showBadge: showSwitcher,
    overlays,
    hidePromptBar: overlays.surpriseMargin || overlays.probeDeck,
    hideLaser: overlays.surpriseMargin,
    hideHeavyChrome: overlays.surpriseMargin,
  };
}
