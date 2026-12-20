/**
 * Named spatial region bookmarks in localStorage, plus a Markdown/Mermaid
 * region export. Viewport bookmarks stay in work-canvas-bookmarks.ts.
 */
import { buildUnsysCanvasSpatialGraph, unsysCanvasScopeBounds } from "@/lib/work-canvas/work-canvas-spatial-graph";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export const UNSYS_CANVAS_REGION_BOOKMARKS_STORAGE_PREFIX = "unsys-canvas.regionBookmarks.v1";

export type UnsysCanvasRegionBookmark = {
  id: string;
  name: string;
  boardId: string;
  elementIds: string[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  scrollX: number;
  scrollY: number;
  zoom: number;
  savedAt: number;
};

function storage(): Pick<Storage, "getItem" | "setItem"> | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function unsysCanvasRegionBookmarksKey(boardId: string): string {
  return `${UNSYS_CANVAS_REGION_BOOKMARKS_STORAGE_PREFIX}:${boardId || "board"}`;
}

function parseList(raw: string | null): UnsysCanvasRegionBookmark[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const rec = item as Record<string, unknown>;
        const id = String(rec.id || "").trim();
        const name = String(rec.name || "").trim();
        if (!id || !name) return null;
        const bounds = rec.bounds && typeof rec.bounds === "object" ? (rec.bounds as Record<string, unknown>) : {};
        const ids = Array.isArray(rec.elementIds) ? rec.elementIds.map((v) => String(v)) : [];
        return {
          id,
          name,
          boardId: String(rec.boardId || ""),
          elementIds: ids,
          bounds: {
            minX: Number(bounds.minX) || 0,
            minY: Number(bounds.minY) || 0,
            maxX: Number(bounds.maxX) || 0,
            maxY: Number(bounds.maxY) || 0,
          },
          scrollX: Number(rec.scrollX) || 0,
          scrollY: Number(rec.scrollY) || 0,
          zoom: Number(rec.zoom) || 1,
          savedAt: Number(rec.savedAt) || 0,
        } satisfies UnsysCanvasRegionBookmark;
      })
      .filter((item): item is UnsysCanvasRegionBookmark => Boolean(item));
  } catch {
    return [];
  }
}

export function readUnsysCanvasRegionBookmarks(boardId: string): UnsysCanvasRegionBookmark[] {
  const store = storage();
  if (!store) return [];
  try {
    return parseList(store.getItem(unsysCanvasRegionBookmarksKey(boardId)));
  } catch {
    return [];
  }
}

export function writeUnsysCanvasRegionBookmarks(
  boardId: string,
  items: readonly UnsysCanvasRegionBookmark[],
): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(unsysCanvasRegionBookmarksKey(boardId), JSON.stringify(items));
  } catch {
    // quota
  }
}

export function saveUnsysCanvasRegionBookmark(input: {
  boardId: string;
  name: string;
  elements: readonly UnsysCanvasElement[];
  scrollX: number;
  scrollY: number;
  zoom: number;
}): UnsysCanvasRegionBookmark | null {
  const name = String(input.name || "").trim();
  if (!name) return null;
  const bounds = unsysCanvasScopeBounds(input.elements);
  if (!bounds) return null;
  const bookmark: UnsysCanvasRegionBookmark = {
    id: `rb-${Date.now()}`,
    name,
    boardId: input.boardId,
    elementIds: input.elements.map((el) => el.id).filter(Boolean),
    bounds,
    scrollX: input.scrollX,
    scrollY: input.scrollY,
    zoom: input.zoom || 1,
    savedAt: Date.now(),
  };
  const items = [bookmark, ...readUnsysCanvasRegionBookmarks(input.boardId).filter((item) => item.name !== name)];
  writeUnsysCanvasRegionBookmarks(input.boardId, items.slice(0, 40));
  return bookmark;
}

export function deleteUnsysCanvasRegionBookmark(boardId: string, id: string): UnsysCanvasRegionBookmark[] {
  const items = readUnsysCanvasRegionBookmarks(boardId).filter((item) => item.id !== id);
  writeUnsysCanvasRegionBookmarks(boardId, items);
  return items;
}

export function exportUnsysCanvasRegionMarkdown(
  elements: readonly UnsysCanvasElement[],
  selectedIds?: readonly string[] | null,
): string {
  const graph = buildUnsysCanvasSpatialGraph(elements, { selectedIds, hop: 1 });
  const lines = [
    "# Region",
    "",
    "## Notes",
    ...graph.nodes
      .filter((node) => !selectedIds?.length || selectedIds.includes(node.id))
      .filter((node) => node.text)
      .slice(0, 40)
      .map((node) => `- [${node.actor}] ${node.text}`),
    "",
    "## Graph",
    "```mermaid",
    graph.mermaid,
    "```",
    "",
    "## Ink",
    graph.inkSummary,
  ];
  return lines.join("\n");
}
