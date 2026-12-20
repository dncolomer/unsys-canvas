"use client";

import {
  UNSYS_CANVAS_FRONTIER_PROJECT_LABEL,
  UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_LABEL,
  UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_OFF_LABEL,
  type UnsysCanvasFrontierVector,
} from "@/lib/thinking-mode/frontier";

export function FrontierControls({
  inspectWake,
  onToggleWake,
  onProject,
  busy,
}: {
  inspectWake: boolean;
  onToggleWake: () => void;
  onProject: () => void;
  busy: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1" data-unsys-canvas-frontier-controls>
      <button
        type="button"
        data-unsys-canvas-frontier-wake
        aria-pressed={inspectWake}
        onClick={onToggleWake}
        className="border border-white/35 bg-black/70 px-1.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/85 hover:border-white"
      >
        {inspectWake ? UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_OFF_LABEL : UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_LABEL}
      </button>
      <button
        type="button"
        data-unsys-canvas-frontier-project
        disabled={busy}
        onClick={onProject}
        className="border border-white/45 bg-black px-1.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-white hover:border-white disabled:opacity-50"
      >
        {busy ? "…" : UNSYS_CANVAS_FRONTIER_PROJECT_LABEL}
      </button>
    </div>
  );
}

export type FrontierVectorScreen = UnsysCanvasFrontierVector & {
  left: number;
  top: number;
};

export function FrontierVectorLayer({
  vectors,
  onPull,
}: {
  vectors: readonly FrontierVectorScreen[];
  onPull: (id: string) => void;
}) {
  if (!vectors.length) return null;
  return (
    <div
      data-unsys-canvas-frontier-vectors
      className="pointer-events-none absolute inset-0 z-[22] overflow-hidden"
    >
      {vectors.map((vector) => (
        <button
          key={vector.id}
          type="button"
          data-unsys-canvas-frontier-vector={vector.id}
          className="pointer-events-auto absolute max-w-[220px] border border-white/25 bg-black/35 px-2 py-1.5 text-left font-mono text-[11px] leading-snug text-white/85 backdrop-blur-[2px] hover:border-white/70 hover:bg-black/55"
          style={{ left: vector.left, top: vector.top }}
          onClick={() => onPull(vector.id)}
        >
          <span className="mb-0.5 block text-[8px] uppercase tracking-[0.16em] text-white/50">
            {vector.kind}
          </span>
          {vector.text}
        </button>
      ))}
    </div>
  );
}
