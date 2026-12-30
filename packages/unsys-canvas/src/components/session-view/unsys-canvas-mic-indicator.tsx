"use client";

/**
 * Always-visible microphone control. Off until a labelled click.
 * Recording canvas work is a different control and does not turn this on.
 */
export function UnsysCanvasMicIndicator({
  listening,
  denied,
  unsupported,
  onStart,
  onStop,
  onUndo,
  canUndo = false,
  disabled = false,
}: {
  listening: boolean;
  denied?: boolean;
  unsupported?: boolean;
  onStart: () => void;
  onStop: () => void;
  onUndo?: () => void;
  canUndo?: boolean;
  disabled?: boolean;
}) {
  const title = unsupported
    ? "Dictation is not available in this browser"
    : denied
      ? "Microphone access is off"
      : listening
        ? "Microphone is on and transcribing voice"
        : "Start dictation. Canvas recording does not use the microphone.";
  return (
    <div
      data-unsys-canvas-mic-indicator=""
      data-unsys-canvas-mic-listening={listening ? "true" : "false"}
      className="pointer-events-auto absolute left-3 top-3 z-[80] flex max-w-[min(24rem,calc(100%-1.5rem))] flex-col items-start gap-1"
    >
      {listening ? (
        <div className="flex flex-wrap items-center justify-end gap-1 rounded-full border border-red-500 bg-red-600 px-2 py-1 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          <span className="relative inline-flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em]">
            Mic on · transcribing voice
          </span>
          <button
            type="button"
            data-unsys-canvas-mic-stop=""
            aria-label="Stop microphone"
            title="Stop microphone"
            onClick={onStop}
            className="rounded-full border border-white/80 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-red-700 hover:bg-red-50"
          >
            Stop
          </button>
          {canUndo && onUndo ? (
            <button
              type="button"
              data-unsys-canvas-mic-undo=""
              aria-label="Undo last voice note"
              title="Undo last voice note"
              onClick={onUndo}
              className="rounded-full border border-white/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white hover:bg-white/15"
            >
              Undo voice
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          data-unsys-canvas-mic-start=""
          aria-pressed="false"
          aria-label="Dictate"
          title={title}
          disabled={disabled || unsupported}
          onClick={onStart}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-black/85 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-neutral-900 disabled:opacity-50"
        >
          Dictate
        </button>
      )}
      {denied ? (
        <p className="max-w-[16rem] text-right font-mono text-[10px] text-red-200">
          Allow the microphone for this site, then press Dictate.
        </p>
      ) : null}
    </div>
  );
}
