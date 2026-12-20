"use client";

import { useState } from "react";
import {
  unsysCanvasThinkingModeDefinition,
  type UnsysCanvasThinkingModeId,
} from "@/lib/thinking-mode/types";

export function UnsysCanvasThinkingModeBadge({
  mode,
  available,
  onCycle,
  onSelect,
  floating = false,
}: {
  mode: UnsysCanvasThinkingModeId;
  available: readonly UnsysCanvasThinkingModeId[];
  onCycle: () => void;
  onSelect: (mode: UnsysCanvasThinkingModeId) => void;
  floating?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const definition = unsysCanvasThinkingModeDefinition(mode);
  if (available.length < 2) return null;
  return (
    <div
      data-unsys-canvas-thinking-badge
      data-unsys-canvas-thinking-badge-floating={floating ? "true" : undefined}
      className={
        floating
          ? "pointer-events-auto absolute bottom-3 left-3 z-[55]"
          : "relative shrink-0"
      }
    >
      <button
        type="button"
        data-unsys-canvas-thinking-badge-open
        title={`${definition.label}. Alt+. cycles.`}
        aria-label={`Thinking mode: ${definition.label}`}
        onClick={() => setOpen((value) => !value)}
        onContextMenu={(event) => {
          event.preventDefault();
          onCycle();
        }}
        className="border border-white/35 bg-black/70 px-1.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/90 hover:border-white hover:text-white"
      >
        {definition.label}
      </button>
      {open ? (
        <div
          className={`absolute z-[56] flex min-w-[9.5rem] flex-col border border-white/30 bg-black/90 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
            floating ? "bottom-full left-0 mb-1" : "bottom-full left-0 mb-1"
          }`}
        >
          {available.map((id) => {
            const item = unsysCanvasThinkingModeDefinition(id);
            const active = id === mode;
            return (
              <button
                key={id}
                type="button"
                data-unsys-canvas-thinking-mode={id}
                className="px-2 py-1 text-left font-mono text-[10px] uppercase tracking-wider text-white/80 hover:bg-white/10 hover:text-white"
                style={{ opacity: active ? 1 : 0.75 }}
                onClick={() => {
                  onSelect(id);
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
