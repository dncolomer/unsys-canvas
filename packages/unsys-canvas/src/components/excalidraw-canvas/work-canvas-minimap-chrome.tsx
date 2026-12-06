"use client";

import { useEffect, useState, type MutableRefObject } from "react";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import { unsysCanvasContentBounds } from "@/lib/work-canvas/work-canvas-scene";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";

/**
 * Self-contained map toggle plus bookmark pins over Excalidraw's own `.minimap`.
 * Does not touch the sidebar or the top-right board menu.
 */
export function WorkCanvasMinimapChrome({
  hostRef,
  apiRef,
  enabled,
  onToggle,
  bookmarks,
  onJump,
  onSave,
  hideList = false,
}: {
  hostRef: MutableRefObject<HTMLDivElement | null>;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  enabled: boolean;
  onToggle: () => void;
  bookmarks: readonly UnsysCanvasBookmark[];
  onJump: (slot: number) => void;
  onSave: (slot: number) => void;
  /** Hide the chip list while the bookmark popover is open so they do not overlap. */
  hideList?: boolean;
}) {
  const [pins, setPins] = useState<{ slot: number; name: string; left: number; top: number }[]>([]);

  useEffect(() => {
    if (!enabled) {
      setPins([]);
      return;
    }
    const place = () => {
      const host = hostRef.current;
      const api = apiRef.current;
      const map = host?.querySelector(".minimap") as HTMLElement | null;
      if (!host || !api || !map) {
        setPins([]);
        return;
      }
      const hostBox = host.getBoundingClientRect();
      const mapBox = map.getBoundingClientRect();
      const elements = (api.getSceneElements() ?? []).filter((el) => !el.isDeleted);
      const bounds = unsysCanvasContentBounds(elements);
      if (!bounds) {
        setPins([]);
        return;
      }
      const pad = 12;
      const worldW = Math.max(1, bounds.maxX - bounds.minX);
      const worldH = Math.max(1, bounds.maxY - bounds.minY);
      const next = bookmarks.map((bookmark) => {
        const cx = bookmark.elementId
          ? (() => {
              const el = elements.find((item) => item.id === bookmark.elementId);
              return el ? Number(el.x) + Number(el.width || 0) / 2 : -bookmark.scrollX;
            })()
          : -bookmark.scrollX;
        const cy = bookmark.elementId
          ? (() => {
              const el = elements.find((item) => item.id === bookmark.elementId);
              return el ? Number(el.y) + Number(el.height || 0) / 2 : -bookmark.scrollY;
            })()
          : -bookmark.scrollY;
        const nx = (cx - bounds.minX) / worldW;
        const ny = (cy - bounds.minY) / worldH;
        return {
          slot: bookmark.slot,
          name: bookmark.name,
          left: mapBox.left - hostBox.left + pad + nx * Math.max(8, mapBox.width - pad * 2),
          top: mapBox.top - hostBox.top + pad + ny * Math.max(8, mapBox.height - pad * 2),
        };
      });
      setPins(next);
    };
    place();
    const timer = window.setInterval(place, 400);
    return () => window.clearInterval(timer);
  }, [apiRef, bookmarks, enabled, hostRef]);

  return (
    <>
      <button
        type="button"
        data-unsys-canvas-minimap-toggle
        aria-pressed={enabled}
        aria-label={enabled ? "Hide mini-map" : "Show mini-map"}
        title={enabled ? "Hide mini-map" : "Show mini-map"}
        onClick={onToggle}
        className="absolute bottom-3 left-56 z-30 border border-white/45 bg-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:border-white"
      >
        Map
      </button>
      {enabled && bookmarks.length && !hideList ? (
        <div
          data-unsys-canvas-minimap-bookmarks
          className="pointer-events-none absolute bottom-14 left-56 z-30 flex max-w-[12rem] flex-col items-start gap-1"
        >
          {bookmarks.map((bookmark) => (
            <button
              key={bookmark.id}
              type="button"
              data-unsys-canvas-minimap-bookmark={bookmark.slot}
              title={`${bookmark.name} — Alt+${bookmark.slot} to jump, Alt+Shift+${bookmark.slot} to save`}
              onClick={() => onJump(bookmark.slot)}
              onContextMenu={(event) => {
                event.preventDefault();
                onSave(bookmark.slot);
              }}
              className="pointer-events-auto border border-white/35 bg-black/90 px-1.5 py-0.5 text-left font-mono text-[10px] text-white/90 hover:border-white"
            >
              <span className="mr-1 text-white/50">{bookmark.slot}</span>
              {bookmark.name}
            </button>
          ))}
        </div>
      ) : null}
      {pins.map((pin) => (
        <button
          key={pin.slot}
          type="button"
          aria-label={`Jump to ${pin.name}`}
          onClick={() => onJump(pin.slot)}
          className="absolute z-30 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-black font-mono text-[9px] text-white"
          style={{ left: pin.left, top: pin.top }}
        >
          {pin.slot}
        </button>
      ))}
    </>
  );
}
