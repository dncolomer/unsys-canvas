"use client";

import { useEffect, useState, type MutableRefObject } from "react";
import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import type { LiveExcalidrawAPI } from "@/components/excalidraw-canvas/excalidraw-api";
import {
  UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS,
  UNSYS_CANVAS_DOCK_ICON_CLASS,
} from "@/components/excalidraw-canvas/work-canvas-dock-icons";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import {
  UNSYS_CANVAS_PROMPT_BAR_TOOLBAR_SELECTOR,
  unsysCanvasMinimapPlacement,
} from "@/lib/work-canvas/work-canvas-chrome";
import { unsysCanvasContentBounds } from "@/lib/work-canvas/work-canvas-scene";

/** Icon toggle kept for hosts that still mount it. Search is the live control. */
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
 * prompt widget; this parks the overview top-right and overlays pins on it.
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
      if (host && map) {
        const boxOf = (el: Element | null) => {
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          if (rect.width < 2 || rect.height < 2) return null;
          if (el instanceof HTMLElement) {
            const style = window.getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
              return null;
            }
          }
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        };
        const hostBox = boxOf(host);
        const header =
          boxOf(host.querySelector("[data-unsys-canvas-top-right]")) ??
          boxOf(host.querySelector("[data-unsys-canvas-invite]")) ??
          boxOf(host.querySelector("[data-unsys-canvas-board-menu]"));
        const toolbar = boxOf(host.querySelector(UNSYS_CANVAS_PROMPT_BAR_TOOLBAR_SELECTOR));
        const mapBox = map.getBoundingClientRect();
        if (hostBox) {
          const placed = unsysCanvasMinimapPlacement({
            host: hostBox,
            mapWidth: mapBox.width || map.offsetWidth,
            mapHeight: mapBox.height || map.offsetHeight,
            header,
            toolbar,
          });
          map.style.cssText = [
            "position: fixed !important",
            `left: ${placed.left}px !important`,
            `inset-inline-start: ${placed.left}px !important`,
            "right: auto !important",
            "inset-inline-end: auto !important",
            `top: ${placed.top}px !important`,
            "bottom: auto !important",
            "transform: none !important",
            "z-index: 60 !important",
            "margin: 0 !important",
          ].join("; ");
        }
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
