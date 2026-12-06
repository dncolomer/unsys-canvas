"use client";

import {
  CommandMark,
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";

/**
 * Minimize / expand control for the left rail, as one small icon at the top.
 * Expanded: a sticky icon (above the topic image) in the rail's top-right corner that floats over the
 * topic image and takes no height. Collapsed: the first icon in the narrow rail.
 */
export function CanvasRailToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand sidebar" : "Minimize sidebar";
  const button = (
    <button
      type="button"
      data-unsys-canvas-rail-toggle
      aria-pressed={collapsed}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={
        collapsed
          ? UNSYS_CANVAS_COMMAND_STRIPE_CLASS
          : "absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center border border-white/30 bg-black/70 text-white/80 backdrop-blur-sm hover:border-white hover:text-white"
      }
    >
      <CommandMark
        id={collapsed ? "rail-expand" : "rail-collapse"}
        label={label}
        className={collapsed ? UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS : "h-3.5 w-3.5"}
      />
    </button>
  );
  if (collapsed) return button;
  return <div className="sticky top-0 z-20 h-0 w-full shrink-0 overflow-visible">{button}</div>;
}
