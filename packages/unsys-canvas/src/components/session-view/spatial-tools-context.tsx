"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { UnsysCanvasSpatialFeatureId, UnsysCanvasSpatialFeatureState } from "@/lib/work-canvas/work-canvas-spatial-features";
import type { UnsysCanvasRegionBookmark } from "@/lib/work-canvas/work-canvas-region-bookmarks";
import type { UnsysCanvasMathResult, UnsysCanvasPlotResult } from "@/lib/work-canvas/work-canvas-math";

export type UnsysCanvasSpatialPanel = "math" | "inspect" | "bookmarks" | null;

export type UnsysCanvasSpatialToolsApi = {
  features: UnsysCanvasSpatialFeatureState;
  hostLocked: Partial<Record<UnsysCanvasSpatialFeatureId, true>>;
  setFeature: (id: UnsysCanvasSpatialFeatureId, on: boolean) => void;
  regionMode: boolean;
  setRegionMode: (on: boolean) => void;
  scopeLocked: boolean;
  scopedCount: number;
  unlockScope: () => void;
  ghostCount: number;
  acceptGhosts: () => void;
  dismissGhosts: () => void;
  radarOn: boolean;
  toggleRadar: () => void;
  tethersOn: boolean;
  toggleTethers: () => void;
  inspectText: string;
  copyInspect: () => void;
  runLens: (id: string, rest?: string) => void;
  runSlash: (id: string, rest?: string) => boolean;
  selectionActive: boolean;
  focusPanel: UnsysCanvasSpatialPanel;
  setFocusPanel: (panel: UnsysCanvasSpatialPanel) => void;
  math: {
    prompt: string;
    expression: string;
    setPrompt: (value: string) => void;
    setExpression: (value: string) => void;
    translating: boolean;
    error: string | null;
    result: UnsysCanvasMathResult | null;
    plot: UnsysCanvasPlotResult | null;
    translate: () => void;
    place: () => void;
  };
  bookmarks: {
    items: readonly UnsysCanvasRegionBookmark[];
    name: string;
    setName: (value: string) => void;
    save: () => void;
    jump: (id: string) => void;
    remove: (id: string) => void;
  };
};

const SpatialToolsContext = createContext<UnsysCanvasSpatialToolsApi | null>(null);
const PublishSpatialToolsContext = createContext<(next: UnsysCanvasSpatialToolsApi | null) => void>(() => {});

export function SpatialToolsProvider({ children }: { children: ReactNode }) {
  const [api, setApi] = useState<UnsysCanvasSpatialToolsApi | null>(null);
  return (
    <PublishSpatialToolsContext.Provider value={setApi}>
      <SpatialToolsContext.Provider value={api}>{children}</SpatialToolsContext.Provider>
    </PublishSpatialToolsContext.Provider>
  );
}

export function useSpatialToolsApi(): UnsysCanvasSpatialToolsApi | null {
  return useContext(SpatialToolsContext);
}

export function usePublishSpatialToolsApi(): (next: UnsysCanvasSpatialToolsApi | null) => void {
  return useContext(PublishSpatialToolsContext);
}
