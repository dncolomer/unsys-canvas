"use client";

import { useEffect, useId, useState } from "react";
import type { UnsysCanvasPoint } from "@/lib/work-canvas/work-canvas-lasso";
import {
  unsysCanvasMarkerAirbrushStamps,
  unsysCanvasMarkerSmoothPathD,
  type UnsysCanvasMarkerStroke,
} from "@/lib/work-canvas/work-canvas-marker";
import {
  unsysCanvasSceneToViewport,
  unsysCanvasViewportToHost,
  type UnsysCanvasHostRect,
} from "@/lib/work-canvas/work-canvas";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

function zoomOf(appState: Record<string, unknown>): number {
  const raw = appState.zoom;
  const value = raw && typeof raw === "object" && "value" in raw ? Number((raw as { value?: unknown }).value) : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function projectPoint(
  point: UnsysCanvasPoint,
  appState: Record<string, unknown>,
  host: UnsysCanvasHostRect,
): UnsysCanvasPoint {
  return unsysCanvasViewportToHost(unsysCanvasSceneToViewport(point, appState), host);
}

export function WorkCanvasMarkerLayer({
  strokes,
  draft,
  painting,
  api,
  host,
}: {
  strokes: readonly UnsysCanvasMarkerStroke[];
  draft: readonly UnsysCanvasPoint[];
  painting: boolean;
  api: LiveExcalidrawAPI | null;
  host: UnsysCanvasHostRect;
}) {
  const filterId = useId().replace(/:/g, "");
  const [, setTick] = useState(0);
  const live = strokes.length > 0 || draft.length > 0;
  useEffect(() => {
    if (!live || !api) return;
    let raf = 0;
    const loop = () => {
      setTick((n) => n + 1);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [api, live]);
  if (!live || !api) return null;
  const appState = (api.getAppState() ?? {}) as Record<string, unknown>;
  const zoom = zoomOf(appState);
  const theme = typeof document !== "undefined"
    ? document.querySelector("[data-unsys-canvas-theme]")?.getAttribute("data-unsys-canvas-theme")
    : null;
  const dark = theme === "dark";
  const ink = dark ? "rgba(255, 196, 72, 0.34)" : "rgba(255, 168, 36, 0.32)";
  const glow = dark ? "rgba(255, 210, 90, 0.28)" : "rgba(255, 150, 20, 0.22)";
  const all: UnsysCanvasMarkerStroke[] = [
    ...strokes,
    ...(draft.length
      ? [{ id: "marker-draft", points: [...draft], radius: 18 / zoom }]
      : []),
  ];
  const filterUrl = `url(#${filterId})`;
  return (
    <svg
      data-unsys-canvas-marker-layer
      data-unsys-canvas-marker-painting={painting ? "true" : undefined}
      className="pointer-events-none absolute inset-0 z-[16]"
      width="100%"
      height="100%"
      style={{ mixBlendMode: dark ? "screen" : "multiply" }}
    >
      <defs>
        <filter id={filterId} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="5.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {all.map((stroke) => {
        const points = stroke.points ?? [];
        if (!points.length) return null;
        const radiusPx = Math.max(7, stroke.radius * zoom);
        const d = unsysCanvasMarkerSmoothPathD(points, (point) => projectPoint(point, appState, host));
        const stamps = unsysCanvasMarkerAirbrushStamps(
          points.map((point) => projectPoint(point, appState, host)),
          radiusPx * 0.32,
        );
        return (
          <g key={stroke.id} filter={filterUrl} data-unsys-canvas-marker-stroke={stroke.id}>
            {d ? (
              <path
                d={d}
                fill="none"
                stroke={glow}
                strokeWidth={radiusPx * 1.7}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={0.7}
              />
            ) : null}
            {stamps.map((stamp, index) => (
              <circle
                key={`${stroke.id}-${index}`}
                cx={stamp.x}
                cy={stamp.y}
                r={radiusPx}
                fill={ink}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
