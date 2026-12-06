"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import {
  UNSYS_CANVAS_CONNECT_COMMAND_ID,
  UNSYS_CANVAS_CONNECT_DWELL_MS,
  restoreUnsysCanvasOrigins,
  snapshotUnsysCanvasOrigins,
  unsysCanvasClientToScene,
  unsysCanvasConnectTargetAt,
  unsysCanvasConnectablePiece,
  type UnsysCanvasElement,
  type UnsysCanvasElementOrigin,
} from "@/lib/work-canvas/work-canvas";
import {
  commitScene,
  liveWorkCanvasScene,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";

/**
 * Connect by dragging one piece onto another.
 * A short hover-dwell (or Shift) arms the drop so ordinary moves stay moves.
 */
export function useWorkCanvasConnect(input: {
  hostRef: MutableRefObject<HTMLDivElement | null>;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  applyingRemoteRef: MutableRefObject<boolean>;
  disabled?: boolean;
  onConnect: (source: UnsysCanvasElement, target: UnsysCanvasElement) => void;
}) {
  const { hostRef, apiRef, applyingRemoteRef, disabled = false, onConnect } = input;
  const onConnectRef = useRef(onConnect);
  onConnectRef.current = onConnect;
  const targetRef = useRef<UnsysCanvasElement | null>(null);
  const armedRef = useRef(false);
  const dwellRef = useRef(0);
  const originsRef = useRef<UnsysCanvasElementOrigin[]>([]);
  const draggingRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;

    const selected = (api: LiveExcalidrawAPI): UnsysCanvasElement[] => {
      const ids = api.getAppState()?.selectedElementIds ?? {};
      return (api.getSceneElements() ?? []).filter((el) => el?.id && ids[el.id] && !el.isDeleted);
    };

    const clearHighlight = (api: LiveExcalidrawAPI | null) => {
      if (!api) return;
      api.updateScene({ appState: { elementsToHighlight: null } as never });
    };

    const highlight = (api: LiveExcalidrawAPI, el: UnsysCanvasElement | null) => {
      api.updateScene({
        appState: { elementsToHighlight: el ? [el] : null } as never,
      });
    };

    const onDown = () => {
      const api = apiRef.current;
      if (!api) return;
      const appState = api.getAppState() ?? {};
      const tool = appState.activeTool as { type?: string } | string | undefined;
      const toolType = typeof tool === "string" ? tool : tool?.type;
      if (appState.editingTextElement || toolType === "laser") return;
      const picked = selected(api).filter(unsysCanvasConnectablePiece);
      if (picked.length !== 1 && !(picked.length === 2 && picked[0]?.containerId === picked[1]?.id)) {
        draggingRef.current = false;
        originsRef.current = [];
        return;
      }
      draggingRef.current = true;
      originsRef.current = snapshotUnsysCanvasOrigins(selected(api));
      armedRef.current = false;
      targetRef.current = null;
    };

    const onMove = (event: PointerEvent) => {
      const api = apiRef.current;
      if (!api || !draggingRef.current) return;
      const appState = api.getAppState() ?? {};
      if (appState.cursorButton !== "down" && !appState.selectedElementsAreBeingDragged) return;
      const ids = new Set(Object.keys(appState.selectedElementIds ?? {}).filter((id) => appState.selectedElementIds?.[id]));
      const scenePoint = unsysCanvasClientToScene(
        { clientX: event.clientX, clientY: event.clientY },
        appState,
      );
      const target = unsysCanvasConnectTargetAt(api.getSceneElements() ?? [], scenePoint, ids);
      if (!target) {
        if (targetRef.current) {
          targetRef.current = null;
          armedRef.current = false;
          window.clearTimeout(dwellRef.current);
          highlight(api, null);
        }
        return;
      }
      if (targetRef.current?.id !== target.id) {
        targetRef.current = target;
        armedRef.current = event.shiftKey;
        window.clearTimeout(dwellRef.current);
        highlight(api, target);
        if (!event.shiftKey) {
          dwellRef.current = window.setTimeout(() => {
            if (targetRef.current?.id === target.id) {
              armedRef.current = true;
              highlight(api, target);
            }
          }, UNSYS_CANVAS_CONNECT_DWELL_MS);
        }
        return;
      }
      if (event.shiftKey) armedRef.current = true;
    };

    const onUp = (event: PointerEvent) => {
      const api = apiRef.current;
      window.clearTimeout(dwellRef.current);
      if (!api || !draggingRef.current) {
        draggingRef.current = false;
        return;
      }
      draggingRef.current = false;
      const target = targetRef.current;
      const armed = armedRef.current || event.shiftKey;
      const origins = originsRef.current;
      targetRef.current = null;
      armedRef.current = false;
      clearHighlight(api);
      if (!target || !armed || !origins.length) return;
      const live = liveWorkCanvasScene(api);
      const restored = restoreUnsysCanvasOrigins(live, origins);
      const sourceId = origins[0]?.id;
      const source =
        restored.elements.find((el) => el.id === sourceId && !el.isDeleted) ??
        restored.elements.find((el) => origins.some((row) => row.id === el.id) && unsysCanvasConnectablePiece(el));
      const liveTarget = restored.elements.find((el) => el.id === target.id && !el.isDeleted);
      if (!source || !liveTarget || source.id === liveTarget.id) return;
      event.preventDefault();
      event.stopPropagation();
      commitScene(
        api,
        { elements: restored.elements },
        { applyingRemote: applyingRemoteRef },
      );
      onConnectRef.current(source, liveTarget);
    };

    host.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.clearTimeout(dwellRef.current);
      host.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [apiRef, applyingRemoteRef, disabled, hostRef]);
}
