import { unsysCanvasCenterScroll } from "@/lib/work-canvas/work-canvas-chrome";

export type UnsysCanvasSpawnRegion = {
  x: number;
  y: number;
  width?: number;
  height?: number;
};

export function unsysCanvasSpawnRegionBounds(region: UnsysCanvasSpawnRegion): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const width = Number(region.width);
  const height = Number(region.height);
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const h = Number.isFinite(height) && height > 0 ? height : 0;
  return {
    minX: region.x,
    minY: region.y,
    maxX: region.x + w,
    maxY: region.y + h,
  };
}

export function unsysCanvasSpawnRegionCamera(
  region: UnsysCanvasSpawnRegion,
  viewport: { width?: number; height?: number; zoom?: { value?: number } | number },
): { scrollX: number; scrollY: number } | null {
  return unsysCanvasCenterScroll(unsysCanvasSpawnRegionBounds(region), viewport);
}
