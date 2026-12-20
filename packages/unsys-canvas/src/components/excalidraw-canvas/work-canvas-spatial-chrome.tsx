"use client";

import { useEffect, useRef, useState } from "react";
import {
  unsysCanvasSceneToViewport,
  unsysCanvasViewportToScene,
  type UnsysCanvasViewportAppState,
} from "@/lib/work-canvas/work-canvas-chrome";
import { unsysCanvasElementsInRect } from "@/lib/work-canvas/work-canvas-spatial-graph";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasTensionPin } from "@/lib/work-canvas/work-canvas-tension";
import type { UnsysCanvasTether } from "@/lib/work-canvas/work-canvas-tethers";

export function WorkCanvasSpatialChrome({
  host,
  appState,
  allElements,
  regionMode,
  onRegionMode,
  onRegionSelect,
  tethersOn,
  tethers,
  radarOn,
  pins,
  onPin,
}: {
  host: HTMLElement | null;
  appState: UnsysCanvasViewportAppState | null;
  allElements: UnsysCanvasElement[];
  regionMode: boolean;
  onRegionMode: (on: boolean) => void;
  onRegionSelect: (els: UnsysCanvasElement[]) => void;
  tethersOn: boolean;
  tethers: UnsysCanvasTether[];
  radarOn: boolean;
  pins: UnsysCanvasTensionPin[];
  onPin: (pin: UnsysCanvasTensionPin) => void;
}) {
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const hostBox = host?.getBoundingClientRect() ?? null;
  const allElementsRef = useRef(allElements);
  allElementsRef.current = allElements;
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const onRegionSelectRef = useRef(onRegionSelect);
  onRegionSelectRef.current = onRegionSelect;
  const onRegionModeRef = useRef(onRegionMode);
  onRegionModeRef.current = onRegionMode;

  useEffect(() => {
    if (!regionMode || !host) return;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-unsys-canvas-prompt], [data-unsys-canvas-spatial-pin]")) return;
      event.preventDefault();
      event.stopPropagation();
      const box = host.getBoundingClientRect();
      setDrag({
        x0: event.clientX - box.left,
        y0: event.clientY - box.top,
        x1: event.clientX - box.left,
        y1: event.clientY - box.top,
      });
    };
    const onMove = (event: PointerEvent) => {
      setDrag((prev) => {
        if (!prev) return prev;
        const box = host.getBoundingClientRect();
        return { ...prev, x1: event.clientX - box.left, y1: event.clientY - box.top };
      });
    };
    const onUp = () => {
      setDrag((prev) => {
        const view = appStateRef.current;
        if (!prev || !view) return null;
        const minX = Math.min(prev.x0, prev.x1);
        const maxX = Math.max(prev.x0, prev.x1);
        const minY = Math.min(prev.y0, prev.y1);
        const maxY = Math.max(prev.y0, prev.y1);
        if (maxX - minX < 8 || maxY - minY < 8) return null;
        const a = unsysCanvasViewportToScene({ x: minX, y: minY }, view);
        const b = unsysCanvasViewportToScene({ x: maxX, y: maxY }, view);
        const hits = unsysCanvasElementsInRect(allElementsRef.current, {
          minX: Math.min(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxX: Math.max(a.x, b.x),
          maxY: Math.max(a.y, b.y),
        });
        if (hits.length) onRegionSelectRef.current(hits);
        onRegionModeRef.current(false);
        return null;
      });
    };
    host.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [host, regionMode]);

  return (
    <>
      {regionMode && drag ? (
        <div
          className="unsys-spatial-lasso"
          style={{
            left: Math.min(drag.x0, drag.x1),
            top: Math.min(drag.y0, drag.y1),
            width: Math.abs(drag.x1 - drag.x0),
            height: Math.abs(drag.y1 - drag.y0),
          }}
        />
      ) : null}
      {radarOn
        ? pins.map((pin) => {
            const pt = unsysCanvasSceneToViewport({ x: pin.x, y: pin.y }, appState);
            return (
              <button
                key={pin.id}
                type="button"
                className="unsys-spatial-pin"
                data-unsys-canvas-spatial-pin
                title={pin.probe}
                style={{
                  left: pt.x - (hostBox?.left ?? 0),
                  top: pt.y - (hostBox?.top ?? 0),
                }}
                onClick={() => onPin(pin)}
              />
            );
          })
        : null}
      {tethersOn && tethers.length && hostBox ? (
        <svg className="unsys-spatial-tether" width="100%" height="100%">
          {tethers.map((tether) => {
            const a = unsysCanvasSceneToViewport(tether.from, appState);
            const b = unsysCanvasSceneToViewport(tether.to, appState);
            const ox = hostBox.left;
            const oy = hostBox.top;
            return (
              <g key={`${tether.fromId}-${tether.toId}`}>
                <line
                  x1={a.x - ox}
                  y1={a.y - oy}
                  x2={b.x - ox}
                  y2={b.y - oy}
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
              </g>
            );
          })}
        </svg>
      ) : null}
    </>
  );
}
