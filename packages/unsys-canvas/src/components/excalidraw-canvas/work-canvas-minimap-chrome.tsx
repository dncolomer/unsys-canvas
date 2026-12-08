"use client";

import { useEffect, useState, type MutableRefObject } from "react";
import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";
import {
  UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS,
  UNSYS_CANVAS_DOCK_ICON_CLASS,
} from "@/components/excalidraw-canvas/work-canvas-dock-icons";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import { unsysCanvasPromptMinimapPlacement } from "@/lib/work-canvas/work-canvas-chrome";
import { unsysCanvasContentBounds } from "@/lib/work-canvas/work-canvas-scene";

/** Icon toggle that lives in the bottom prompt widget. */
export function WorkCanvasMinimapToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-unsys-canvas-minimap-toggle
      aria-pressed={enabled}
      aria-label={enabled ? "Hide mini-map" : "Show mini-map"}
      title={enabled ? "Hide mini-map" : "Show mini-map"}
      onClick={onToggle}
      className={enabled ? UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS : UNSYS_CANVAS_DOCK_ICON_CLASS}
    >
      <CommandMark id="minimap" className="h-3.5 w-3.5" />
    </button>
  );
}

/**
 * Bookmark pins over Excalidraw's own `.minimap`. The map toggle lives in the
 * prompt widget; this only overlays pins on the overview.
 */
export function WorkCanvasMinimapChrome({
  hostRef,
  apiRef,
  enabled,
  bookmarks,
  onJump,
}: {
  hostRef: MutableRefObject<HTMLDivElement | null>;
  apiRef: MutableRefObject<LiveExcalidrawAPI | null>;
  enabled: boolean;
  bookmarks: readonly UnsysCanvasBookmark[];
  onJump: (slot: number) => void;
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
      const prompt = (host?.querySelector("[data-unsys-canvas-prompt-frame]") ??
        host?.querySelector("[data-unsys-canvas-prompt]")) as HTMLElement | null;
      if (map && prompt) {
        const promptBox = prompt.getBoundingClientRect();
        const chip = host?.querySelector("[data-unsys-canvas-prompt-chip]") as HTMLElement | null;
        const popover = host?.querySelector("[data-unsys-canvas-bookmark-popover]") as HTMLElement | null;
        const placed = unsysCanvasPromptMinimapPlacement({
          prompt: {
            left: promptBox.left,
            right: promptBox.right,
            top: promptBox.top,
            bottom: promptBox.bottom,
          },
          mapWidth: map.getBoundingClientRect().width || map.offsetWidth,
          viewportHeight: window.innerHeight,
          chip: chip ? chip.getBoundingClientRect() : null,
          popover: popover ? popover.getBoundingClientRect() : null,
        });
        map.style.cssText = [
          "position: fixed !important",
          `left: ${placed.left}px !important`,
          `inset-inline-start: ${placed.left}px !important`,
          "right: auto !important",
          "inset-inline-end: auto !important",
          "top: auto !important",
          `bottom: ${placed.bottom}px !important`,
          "transform: none !important",
          "z-index: 60 !important",
          "margin: 0 !important",
        ].join("; ");
      }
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

  if (!enabled) return null;

  return (
    <>
      {pins.map((pin) => (
        <button
          key={pin.slot}
          type="button"
          aria-label={`Jump to ${pin.name}`}
          onClick={() => onJump(pin.slot)}
          className="absolute z-[50] flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-black font-mono text-[9px] text-white"
          style={{ left: pin.left, top: pin.top }}
        >
          {pin.slot}
        </button>
      ))}
    </>
  );
}
