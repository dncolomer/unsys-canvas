"use client";

import { useCallback, useRef, useState, type MutableRefObject } from "react";
import {
  commitScene,
  followViewport,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";
import {
  unsysCanvasApplyFocusLatestView,
  unsysCanvasCaptureFocusLatestOpacities,
  unsysCanvasFocusLatestIdSet,
  unsysCanvasFocusLatestSignature,
  unsysCanvasFocusLatestViewNeedsApply,
  unsysCanvasRestoreFocusLatestView,
  UNSYS_CANVAS_FOCUS_LATEST_EMPTY_HINT,
} from "@/lib/work-canvas/work-canvas-focus-latest";
import { unsysCanvasZoomValue } from "@/lib/work-canvas/work-canvas-chrome";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

type ViewportSnapshot = { scrollX: number; scrollY: number; zoom: number };

function readViewport(api: LiveExcalidrawAPI): ViewportSnapshot {
  const appState = api.getAppState() ?? {};
  return {
    scrollX: Number(appState.scrollX) || 0,
    scrollY: Number(appState.scrollY) || 0,
    zoom: unsysCanvasZoomValue(appState),
  };
}

export function useWorkCanvasFocusLatest(input: {
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  applyingRemoteRef: MutableRefObject<boolean>;
}) {
  const { apiRef, applyingRemoteRef } = input;
  const [enabled, setEnabled] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [focusedIds, setFocusedIds] = useState<string[]>([]);
  const enabledRef = useRef(false);
  const opacityByIdRef = useRef(new Map<string, number>());
  const savedViewportRef = useRef<ViewportSnapshot | null>(null);
  const focusedSigRef = useRef("");
  const hintTimerRef = useRef<number | null>(null);
  const applyingViewRef = useRef(false);

  const showHint = useCallback((message: string) => {
    setHint(message);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHint(null), 2200);
  }, []);

  const liveElements = useCallback((): UnsysCanvasElement[] => {
    return [...(apiRef.current?.getSceneElements() ?? [])];
  }, [apiRef]);

  const applyView = useCallback(
    (elements: readonly UnsysCanvasElement[], focused: ReadonlySet<string>, fit: boolean) => {
      const api = apiRef.current;
      if (!api) return;
      unsysCanvasCaptureFocusLatestOpacities(elements, opacityByIdRef.current);
      const next = unsysCanvasApplyFocusLatestView(elements, focused);
      applyingViewRef.current = true;
      commitScene(api, { elements: next }, { applyingRemote: applyingRemoteRef });
      queueMicrotask(() => {
        applyingViewRef.current = false;
      });
      if (fit) {
        const target = next.filter((el) => focused.has(el.id) && !el.isDeleted);
        followViewport(api, target, { fit: "scale-down", animation: { duration: 280 } });
      }
    },
    [apiRef, applyingRemoteRef],
  );

  const restoreView = useCallback(
    (elements: readonly UnsysCanvasElement[]) => {
      const api = apiRef.current;
      if (!api) return;
      const restored = unsysCanvasRestoreFocusLatestView(elements, opacityByIdRef.current);
      applyingViewRef.current = true;
      commitScene(api, { elements: restored }, { applyingRemote: applyingRemoteRef });
      queueMicrotask(() => {
        applyingViewRef.current = false;
      });
      const saved = savedViewportRef.current;
      if (saved) {
        commitScene(
          api,
          { appState: { zoom: { value: saved.zoom }, scrollX: saved.scrollX, scrollY: saved.scrollY } },
          { remote: false },
        );
      }
    },
    [apiRef, applyingRemoteRef],
  );

  const turnOff = useCallback(() => {
    if (!enabledRef.current) return;
    enabledRef.current = false;
    setEnabled(false);
    restoreView(liveElements());
    opacityByIdRef.current = new Map();
    savedViewportRef.current = null;
    focusedSigRef.current = "";
    setFocusedIds([]);
  }, [liveElements, restoreView]);

  const turnOn = useCallback(() => {
    const api = apiRef.current;
    const elements = liveElements();
    const focused = unsysCanvasFocusLatestIdSet(elements);
    if (!focused.size) {
      showHint(UNSYS_CANVAS_FOCUS_LATEST_EMPTY_HINT);
      return;
    }
    if (!enabledRef.current && api) {
      savedViewportRef.current = readViewport(api);
    }
    enabledRef.current = true;
    setEnabled(true);
    focusedSigRef.current = unsysCanvasFocusLatestSignature(focused);
    setFocusedIds([...focused]);
    applyView(elements, focused, true);
  }, [apiRef, applyView, liveElements, showHint]);

  const toggle = useCallback(() => {
    if (enabledRef.current) turnOff();
    else turnOn();
  }, [turnOff, turnOn]);

  const stripForPersist = useCallback((elements: readonly UnsysCanvasElement[]): UnsysCanvasElement[] => {
    if (!enabledRef.current) return elements as UnsysCanvasElement[];
    return unsysCanvasRestoreFocusLatestView(elements, opacityByIdRef.current);
  }, []);

  const syncFromScene = useCallback(
    (elements: readonly UnsysCanvasElement[]) => {
      if (!enabledRef.current || applyingViewRef.current) return;
      const focused = unsysCanvasFocusLatestIdSet(elements);
      if (!focused.size) {
        turnOff();
        return;
      }
      const sig = unsysCanvasFocusLatestSignature(focused);
      const moved = sig !== focusedSigRef.current;
      if (moved) {
        focusedSigRef.current = sig;
        setFocusedIds([...focused]);
      }
      if (moved || unsysCanvasFocusLatestViewNeedsApply(elements, focused)) {
        applyView(elements, focused, moved);
      }
    },
    [applyView, turnOff],
  );

  return {
    enabled,
    hint,
    focusedIds,
    toggle,
    turnOff,
    turnOn,
    stripForPersist,
    syncFromScene,
    applyingViewRef,
  };
}
