"use client";

import {
  resolveUnsysCanvasThinkingModes,
  unsysCanvasThinkingModeDefinition,
  unsysCanvasThinkingModeSwitcherVisible,
  UNSYS_CANVAS_THINKING_MODE_CATALOG,
  type UnsysCanvasThinkingModeId,
} from "@/lib/thinking-mode/types";

export function UnsysCanvasThinkingModePicker({
  value,
  onChange,
  availableThinkingModes,
  allowedModes,
  showThinkingModeSwitcher,
  showThinkingModeBadge,
}: {
  value: UnsysCanvasThinkingModeId;
  onChange: (mode: UnsysCanvasThinkingModeId) => void;
  availableThinkingModes?: readonly UnsysCanvasThinkingModeId[] | null;
  allowedModes?: readonly UnsysCanvasThinkingModeId[] | null;
  showThinkingModeSwitcher?: boolean;
  showThinkingModeBadge?: boolean;
}) {
  const available = resolveUnsysCanvasThinkingModes(availableThinkingModes ?? allowedModes);
  const visible = unsysCanvasThinkingModeSwitcherVisible({
    showThinkingModeSwitcher,
    showThinkingModeBadge,
    availableThinkingModes: available,
  });
  if (!visible) return null;
  const current = unsysCanvasThinkingModeDefinition(value);
  return (
    <fieldset className="flex flex-col gap-1" data-unsys-canvas-thinking-mode-picker>
      <legend
        className="font-mono text-[10px] uppercase tracking-wider"
        style={{ color: "var(--unsys-canvas-sidebar-muted)" }}
      >
        Thinking mode
      </legend>
      <p
        className="font-mono text-[10px] leading-snug"
        style={{ color: "var(--unsys-canvas-sidebar-muted)" }}
      >
        Switch harnesses when the way you think changes. Open World is the default board.
      </p>
      <div className="grid grid-cols-1 gap-1">
        {UNSYS_CANVAS_THINKING_MODE_CATALOG.filter((item) => available.includes(item.id)).map(
          (item) => {
            const active = item.id === current.id;
            return (
              <button
                key={item.id}
                type="button"
                data-unsys-canvas-thinking-mode={item.id}
                aria-pressed={active}
                onClick={() => onChange(item.id)}
                className="border px-2 py-1.5 text-left font-mono"
                style={{
                  borderColor: active
                    ? "var(--unsys-canvas-sidebar-accent)"
                    : "var(--unsys-canvas-sidebar-border)",
                  backgroundColor: active
                    ? "var(--unsys-canvas-sidebar-accent)"
                    : "var(--unsys-canvas-sidebar-panel)",
                  color: active
                    ? "var(--unsys-canvas-sidebar-bg)"
                    : "var(--unsys-canvas-sidebar-text)",
                }}
              >
                <span className="block text-[11px] font-semibold uppercase tracking-wider">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug opacity-90">
                  {item.tagline}. {item.description}
                </span>
              </button>
            );
          },
        )}
      </div>
    </fieldset>
  );
}
