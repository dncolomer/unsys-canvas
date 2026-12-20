"use client";

import type { UnsysCanvasPoint } from "@/lib/work-canvas/work-canvas-lasso";
import {
  unsysCanvasSceneToViewport,
  unsysCanvasViewportToHost,
  type UnsysCanvasHostRect,
} from "@/lib/work-canvas/work-canvas";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

export function WorkCanvasLassoLayer({
  path,
  active,
  api,
  host,
}: {
  path: readonly UnsysCanvasPoint[];
  active: boolean;
  api: LiveExcalidrawAPI | null;
  host: UnsysCanvasHostRect;
}) {
  if (!active || path.length < 2 || !api) return null;
  const appState = api.getAppState() ?? {};
  const points = path.map((point) =>
    unsysCanvasViewportToHost(unsysCanvasSceneToViewport(point, appState), host),
  );
  const d = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ");
  return (
    <svg
      data-unsys-canvas-lasso-layer
      className="pointer-events-none absolute inset-0 z-[16]"
      width="100%"
      height="100%"
    >
      <path
        d={`${d} Z`}
        fill="rgba(255,255,255,0.12)"
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
