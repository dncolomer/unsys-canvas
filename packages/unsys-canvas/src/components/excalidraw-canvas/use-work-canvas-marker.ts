"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { unsysCanvasClientToScene } from "@/lib/work-canvas/work-canvas-fragments";
import {
  UNSYS_CANVAS_MARKER_RADIUS,
  unsysCanvasSimplifyMarkerStroke,
  type UnsysCanvasMarkerStroke,
} from "@/lib/work-canvas/work-canvas-marker";
import type { UnsysCanvasPoint } from "@/lib/work-canvas/work-canvas-lasso";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

function zoomOf(api: LiveExcalidrawAPI | null): number {
  const raw = api?.getAppState()?.zoom;
  const value = raw && typeof raw === "object" && "value" in raw ? Number((raw as { value?: unknown }).value) : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export function useWorkCanvasMarker(input: {
  hostRef: MutableRefObject<HTMLElement | null>;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  disabled?: boolean;
}) {
  const { hostRef, apiRef, disabled = false } = input;
  const [painting, setPainting] = useState(false);
  const [strokes, setStrokes] = useState<UnsysCanvasMarkerStroke[]>([]);
  const [draft, setDraft] = useState<UnsysCanvasPoint[]>([]);
  const drawingRef = useRef(false);
  const draftRef = useRef<UnsysCanvasPoint[]>([]);
  const spaceRef = useRef(false);
  const toolWhenEnteredRef = useRef<string | null>(null);
  const strokesRef = useRef<UnsysCanvasMarkerStroke[]>([]);
  strokesRef.current = strokes;

  const clear = useCallback(() => {
    strokesRef.current = [];
    setStrokes([]);
    draftRef.current = [];
    setDraft([]);
    drawingRef.current = false;
  }, []);

  const stopPainting = useCallback(() => {
    setPainting(false);
    drawingRef.current = false;
    draftRef.current = [];
    setDraft([]);
    toolWhenEnteredRef.current = null;
  }, []);

  const toggle = useCallback(() => {
    setPainting((prev) => {
      const next = !prev;
      drawingRef.current = false;
      draftRef.current = [];
      setDraft([]);
      if (next) {
        const tool = apiRef.current?.getAppState()?.activeTool as { type?: unknown } | undefined;
        toolWhenEnteredRef.current = typeof tool?.type === "string" ? tool.type : "selection";
      } else {
        toolWhenEnteredRef.current = null;
      }
      return next;
    });
  }, [apiRef]);

  useEffect(() => {
    if (!painting || disabled) return;
    const host = hostRef.current;
    const api = apiRef.current;
    if (!host || !api) return;

    const scenePoint = (event: PointerEvent): UnsysCanvasPoint => {
      const appState = (api.getAppState() ?? {}) as {
        scrollX?: number;
        scrollY?: number;
        zoom?: { value?: number } | number;
        offsetLeft?: number;
        offsetTop?: number;
      };
      const hostBox = host.getBoundingClientRect();
      return unsysCanvasClientToScene(
        { clientX: event.clientX, clientY: event.clientY },
        {
          scrollX: appState.scrollX,
          scrollY: appState.scrollY,
          zoom: appState.zoom,
          offsetLeft: appState.offsetLeft,
          offsetTop: appState.offsetTop,
        },
        { left: hostBox.left, top: hostBox.top },
      );
    };

    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "textarea, input, button, .App-toolbar, [data-unsys-canvas-prompt], [data-unsys-canvas-toolbar-marker]",
        )
      ) {
        return;
      }
      if (event.button !== 0) return;
      if (spaceRef.current || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      drawingRef.current = true;
      const start = scenePoint(event);
      draftRef.current = [start];
      setDraft([start]);
    };
    const onMove = (event: PointerEvent) => {
      if (!drawingRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      const next = scenePoint(event);
      draftRef.current = unsysCanvasSimplifyMarkerStroke([...draftRef.current, next]);
      setDraft(draftRef.current);
    };
    const onUp = () => {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      const points = unsysCanvasSimplifyMarkerStroke(draftRef.current);
      draftRef.current = [];
      setDraft([]);
      if (!points.length) return;
      const zoom = zoomOf(api);
      const stroke: UnsysCanvasMarkerStroke = {
        id: `marker-${Date.now()}-${strokesRef.current.length}`,
        points,
        radius: UNSYS_CANVAS_MARKER_RADIUS / zoom,
      };
      const next = [...strokesRef.current, stroke];
      strokesRef.current = next;
      setStrokes(next);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.key === " ") spaceRef.current = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.key === " ") spaceRef.current = false;
    };

    host.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [apiRef, disabled, hostRef, painting]);

  useEffect(() => {
    if (!painting || disabled) return;
    const tick = window.setInterval(() => {
      const type = (apiRef.current?.getAppState()?.activeTool as { type?: unknown } | undefined)?.type;
      const entered = toolWhenEnteredRef.current;
      if (typeof type === "string" && entered && type !== entered) stopPainting();
    }, 120);
    return () => window.clearInterval(tick);
  }, [apiRef, disabled, painting, stopPainting]);

  useEffect(() => {
    if (disabled && painting) stopPainting();
  }, [disabled, painting, stopPainting]);

  return {
    markerPainting: painting,
    markerStrokes: strokes,
    markerDraft: draft,
    toggleMarker: toggle,
    stopMarkerPainting: stopPainting,
    clearMarker: clear,
    markerStrokesRef: strokesRef,
  };
}
