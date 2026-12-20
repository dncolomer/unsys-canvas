"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  commitScene,
  type LiveExcalidrawAPI,
} from "@/components/excalidraw-canvas/excalidraw-api";
import { unsysCanvasClientToScene } from "@/lib/work-canvas/work-canvas-fragments";
import {
  unsysCanvasLassoSelectIds,
  type UnsysCanvasPoint,
} from "@/lib/work-canvas/work-canvas-lasso";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export function useWorkCanvasLasso(input: {
  hostRef: MutableRefObject<HTMLElement | null>;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  disabled?: boolean;
}) {
  const { hostRef, apiRef, disabled = false } = input;
  const [active, setActive] = useState(false);
  const [path, setPath] = useState<UnsysCanvasPoint[]>([]);
  const drawingRef = useRef(false);
  const shiftRef = useRef(false);
  const pathRef = useRef<UnsysCanvasPoint[]>([]);

  const toggle = useCallback(() => {
    setActive((prev) => {
      const next = !prev;
      if (!next) {
        drawingRef.current = false;
        pathRef.current = [];
        setPath([]);
      }
      return next;
    });
  }, []);

  const applySelection = useCallback(
    (polygon: UnsysCanvasPoint[], additive: boolean) => {
      const api = apiRef.current;
      if (!api || polygon.length < 3) return;
      const elements = (api.getSceneElements() ?? []) as UnsysCanvasElement[];
      const current = Object.entries(api.getAppState()?.selectedElementIds ?? {})
        .filter(([, on]) => on)
        .map(([id]) => id);
      const ids = unsysCanvasLassoSelectIds(elements, polygon, current, additive);
      commitScene(api, {
        appState: {
          selectedElementIds: Object.fromEntries(ids.map((id) => [id, true])),
        },
      });
    },
    [apiRef],
  );

  useEffect(() => {
    if (!active || disabled) return;
    const host = hostRef.current;
    const api = apiRef.current;
    if (!host || !api) return;

    const scenePoint = (event: PointerEvent): UnsysCanvasPoint =>
      unsysCanvasClientToScene(
        { clientX: event.clientX, clientY: event.clientY },
        api.getAppState() ?? {},
      );

    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("textarea, input, button, .App-toolbar, [data-unsys-canvas-prompt]")) {
        return;
      }
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      drawingRef.current = true;
      shiftRef.current = event.shiftKey;
      const start = scenePoint(event);
      pathRef.current = [start];
      setPath([start]);
    };
    const onMove = (event: PointerEvent) => {
      if (!drawingRef.current) return;
      event.preventDefault();
      const next = scenePoint(event);
      const last = pathRef.current[pathRef.current.length - 1];
      if (last && Math.hypot(next.x - last.x, next.y - last.y) < 1.5) return;
      pathRef.current = [...pathRef.current, next];
      setPath(pathRef.current);
    };
    const onUp = (event: PointerEvent) => {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      const polygon = [...pathRef.current, scenePoint(event)];
      pathRef.current = [];
      setPath([]);
      applySelection(polygon, shiftRef.current || event.shiftKey);
    };

    host.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
    };
  }, [active, apiRef, applySelection, disabled, hostRef]);

  useEffect(() => {
    if (disabled && active) setActive(false);
  }, [active, disabled]);

  return {
    lassoActive: active,
    lassoPath: path,
    toggleLasso: toggle,
    setLassoActive: setActive,
  };
}
