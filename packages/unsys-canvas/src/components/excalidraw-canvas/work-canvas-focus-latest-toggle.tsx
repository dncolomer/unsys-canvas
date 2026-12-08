"use client";

import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import {
  UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS,
  UNSYS_CANVAS_DOCK_ICON_CLASS,
} from "@/components/excalidraw-canvas/work-canvas-dock-icons";
import {
  UNSYS_CANVAS_FOCUS_LATEST_CHIP_LABEL,
  UNSYS_CANVAS_FOCUS_LATEST_LABEL,
} from "@/lib/work-canvas/work-canvas-focus-latest";

export function WorkCanvasFocusLatestToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-unsys-canvas-focus-latest-toggle
      aria-pressed={enabled}
      aria-label={enabled ? "Show the full board" : UNSYS_CANVAS_FOCUS_LATEST_LABEL}
      title={enabled ? "Show the full board" : UNSYS_CANVAS_FOCUS_LATEST_LABEL}
      onClick={onToggle}
      className={enabled ? UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS : UNSYS_CANVAS_DOCK_ICON_CLASS}
    >
      <CommandMark id="focus" className="h-3.5 w-3.5" />
    </button>
  );
}

export function WorkCanvasFocusLatestChip({
  enabled,
  onDismiss,
}: {
  enabled: boolean;
  onDismiss: () => void;
}) {
  if (!enabled) return null;
  return (
    <div
      data-unsys-canvas-focus-latest-chip
      className="pointer-events-auto absolute bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 border border-white/45 bg-black px-1.5 py-0.5 font-mono text-[11px] text-white/90"
      role="status"
    >
      <span>{UNSYS_CANVAS_FOCUS_LATEST_CHIP_LABEL}</span>
      <button
        type="button"
        data-unsys-canvas-focus-latest-chip-clear
        aria-label="Show the full board"
        title="Show the full board"
        className="shrink-0 px-0.5 text-white/55 hover:text-white"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}

export function WorkCanvasFocusLatestHint({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      data-unsys-canvas-focus-latest-hint
      className="pointer-events-none absolute bottom-24 left-1/2 z-30 -translate-x-1/2 border border-white/40 bg-black px-3 py-2 font-mono text-[11px] text-white"
      role="status"
    >
      {message}
    </div>
  );
}
