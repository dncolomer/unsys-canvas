"use client";

import { useEffect, useState } from "react";
import type { UnsysCanvasPoint } from "@/lib/work-canvas/work-canvas-lasso";
import type { UnsysCanvasMarkerStroke } from "@/lib/work-canvas/work-canvas-marker";
import {
  unsysCanvasSceneToViewport,
  unsysCanvasViewportToHost,
  type UnsysCanvasHostRect,
} from "@/lib/work-canvas/work-canvas";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

function pathD(
  points: readonly UnsysCanvasPoint[],
  appState: Record<string, unknown>,
  host: UnsysCanvasHostRect,
): string {
  return points
    .map((point, index) => {
      const at = unsysCanvasViewportToHost(unsysCanvasSceneToViewport(point, appState), host);
      return `${index === 0 ? "M" : "L"}${at.x.toFixed(1)} ${at.y.toFixed(1)}`;
    })
    .join(" ");
}

function zoomOf(appState: Record<string, unknown>): number {
  const raw = appState.zoom;
  const value = raw && typeof raw === "object" && "value" in raw ? Number((raw as { value?: unknown }).value) : Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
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
  const [, setTick] = useState(0);
  const live = strokes.length > 0 || draft.length > 1;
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
  const ink = dark ? "rgba(255, 196, 72, 0.42)" : "rgba(255, 168, 36, 0.38)";
  const glow = dark ? "rgba(255, 210, 90, 0.55)" : "rgba(255, 150, 20, 0.4)";
  const all: UnsysCanvasMarkerStroke[] = [
    ...strokes,
    ...(draft.length > 1
      ? [{ id: "marker-draft", points: [...draft], radius: 18 / zoom }]
      : []),
  ];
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
        <filter id="unsys-marker-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {all.map((stroke) => {
        const d = pathD(stroke.points, appState, host);
        if (!d) return null;
        const width = Math.max(8, stroke.radius * 2 * zoom);
        return (
          <g key={stroke.id} filter="url(#unsys-marker-glow)">
            <path
              d={d}
              fill="none"
              stroke={glow}
              strokeWidth={width * 1.35}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={0.55}
            />
            <path
              d={d}
              fill="none"
              stroke={ink}
              strokeWidth={width}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </svg>
  );
}
