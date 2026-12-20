"use client";

import {
  UNSYS_CANVAS_SURPRISE_PULL_LABEL,
  UNSYS_CANVAS_SURPRISE_REFRESH_LABEL,
  type UnsysCanvasSurpriseSignal,
} from "@/lib/thinking-mode/surprise-margin";

export function SurpriseMarginStrip({
  signals,
  busy,
  onRefresh,
  onPull,
}: {
  signals: readonly UnsysCanvasSurpriseSignal[];
  busy: boolean;
  onRefresh: () => void;
  onPull: (kind: UnsysCanvasSurpriseSignal["kind"]) => void;
}) {
  return (
    <aside
      data-unsys-canvas-surprise-margin
      className="pointer-events-auto absolute bottom-16 right-2 top-14 z-[40] flex w-[13.5rem] flex-col border border-white/20 bg-black/40 p-2 text-white backdrop-blur-[6px]"
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/55">
          Surprise
        </span>
        <button
          type="button"
          data-unsys-canvas-surprise-refresh
          disabled={busy}
          onClick={onRefresh}
          className="border border-white/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-white/80 hover:border-white disabled:opacity-50"
        >
          {busy ? "…" : UNSYS_CANVAS_SURPRISE_REFRESH_LABEL}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {signals.length ? (
          signals.map((signal) => (
            <div
              key={signal.kind}
              data-unsys-canvas-surprise-signal={signal.kind}
              className="border border-white/15 bg-black/25 px-1.5 py-1.5"
            >
              <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-white/45">
                {signal.label}
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/90">{signal.text}</p>
              <button
                type="button"
                data-unsys-canvas-surprise-pull={signal.kind}
                onClick={() => onPull(signal.kind)}
                className="mt-1.5 font-mono text-[9px] uppercase tracking-wider text-white/70 underline-offset-2 hover:text-white hover:underline"
              >
                {UNSYS_CANVAS_SURPRISE_PULL_LABEL}
              </button>
            </div>
          ))
        ) : (
          <p className="font-mono text-[10px] leading-snug text-white/40">
            Draw, then pause. A pulse will watch the frontier. Nothing is placed on the board unless you pull it.
          </p>
        )}
      </div>
    </aside>
  );
}
