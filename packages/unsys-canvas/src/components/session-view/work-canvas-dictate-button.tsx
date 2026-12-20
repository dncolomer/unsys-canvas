"use client";

import { useEffect, useRef, useState } from "react";
import {
  UNSYS_CANVAS_DICTATE_LABEL,
  UNSYS_CANVAS_DICTATE_RUN_LABEL,
  UNSYS_CANVAS_DICTATE_STOP_LABEL,
  advanceUnsysDictateCapture,
  unsysDictateCaptureText,
  noteUnsysDictateTranscript,
  startUnsysDictateCapture,
  type UnsysDictateCapture,
} from "@/lib/work-canvas/work-canvas-dictate";
import {
  CommandMark,
  UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";

function dictateButtonClass(
  kind: "idle" | "stop" | "run",
  square: boolean,
  wide: boolean,
  plate: boolean,
  iconOnly: boolean,
) {
  const pressed = kind === "idle" ? " aria-pressed:bg-white aria-pressed:text-neutral-950" : "";
  if (iconOnly) return `${UNSYS_CANVAS_COMMAND_STRIPE_CLASS}${pressed}`;
  if (plate) return `${UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}${pressed}`;
  if (square) {
    return `pointer-events-auto flex min-h-9 w-full min-w-0 items-center justify-start gap-1.5 whitespace-nowrap rounded-none border border-white bg-neutral-950 px-1.5 py-2 text-left font-mono text-[11px] font-semibold text-white hover:bg-neutral-800${pressed}`;
  }
  if (wide) {
    return `pointer-events-auto flex h-full min-h-0 min-w-0 w-full items-center justify-center gap-1 rounded-none border border-white bg-neutral-950 px-2 py-1.5 text-[11px] text-center font-semibold uppercase tracking-wider text-white hover:bg-neutral-800${pressed}`;
  }
  return `pointer-events-auto inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-none border border-white bg-neutral-950 px-4 py-2.5 text-sm text-center font-semibold uppercase tracking-wider text-white shadow-[0_12px_40px_rgba(0,0,0,0.55)] hover:bg-neutral-800${pressed}`;
}

export function UnsysCanvasDictateButton({
  transcript,
  getLiveTranscript,
  onLiveText,
  onCommit,
  onRun,
  onActiveChange,
  square = false,
  wide = false,
  plate = false,
  iconOnly = false,
  listening,
}: {
  transcript: string;
  getLiveTranscript?: () => string;
  /** Writes the transcript onto the canvas as recognition updates. */
  onLiveText: (text: string) => void;
  /** Stop. The canvas records the finished transcript. */
  onCommit: (text: string) => void;
  /** Stop and run Run on the dictate note. */
  onRun?: (text: string) => void;
  /** Optional. Calibration starts speech only while this button is active. */
  onActiveChange?: (active: boolean) => void;
  /** Left and right docks: a short row with the name beside a mark. */
  square?: boolean;
  /** Sidebar board row: full width, apart from the command grid. */
  wide?: boolean;
  /** Commands grid tile. */
  plate?: boolean;
  /** Collapsed rail: square icon, no label. */
  iconOnly?: boolean;
  /** When the shared mic stops (Run, etc.), drop out of the recording UI. */
  listening?: boolean;
}) {
  const [dictating, setDictating] = useState(false);
  const captureRef = useRef<UnsysDictateCapture | null>(null);
  const onLiveTextRef = useRef(onLiveText);
  onLiveTextRef.current = onLiveText;
  const liveTranscriptRef = useRef(getLiveTranscript);
  liveTranscriptRef.current = getLiveTranscript;

  useEffect(() => {
    if (!captureRef.current) return;
    const advanced = advanceUnsysDictateCapture(
      captureRef.current,
      liveTranscriptRef.current?.() ?? transcript,
    );
    captureRef.current = advanced.capture;
    onLiveTextRef.current(advanced.text);
  }, [transcript]);

  useEffect(() => {
    if (listening !== false) return;
    if (!captureRef.current && !dictating) return;
    captureRef.current = null;
    setDictating(false);
  }, [listening, dictating]);

  useEffect(() => {
    if (!dictating || !getLiveTranscript) return;
    const tick = window.setInterval(() => {
      if (!captureRef.current) return;
      const next = liveTranscriptRef.current?.() ?? "";
      const advanced = advanceUnsysDictateCapture(captureRef.current, next);
      captureRef.current = advanced.capture;
      onLiveTextRef.current(advanced.text);
    }, 400);
    return () => window.clearInterval(tick);
  }, [dictating, getLiveTranscript]);

  const closeCapture = () => {
    if (!captureRef.current) return "";
    const text = unsysDictateCaptureText(
      noteUnsysDictateTranscript(
        captureRef.current,
        liveTranscriptRef.current?.() ?? transcript,
      ),
    );
    captureRef.current = null;
    setDictating(false);
    onActiveChange?.(false);
    return text;
  };

  const finish = () => {
    if (!captureRef.current) return;
    onCommit(closeCapture());
  };

  const finishAndRun = () => {
    if (!captureRef.current) return;
    const text = closeCapture();
    if (onRun) onRun(text);
    else onCommit(text);
  };

  const markClass = iconOnly
    ? UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS
    : plate
      ? UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS
      : "h-3.5 w-3.5";
  const showLabel = !iconOnly;
  return (
    <div
      data-unsys-canvas-canvas-dictate
      data-unsys-canvas-command="dictate"
      className={
        iconOnly
          ? `flex w-10 shrink-0 flex-col${dictating ? " gap-0.5" : ""}`
          : `flex h-full min-h-0 w-full min-w-0${dictating ? " col-span-2" : ""}`
      }
    >
      {dictating ? (
        <div
          className={
            iconOnly
              ? "flex w-10 flex-col gap-0.5"
              : "grid h-full min-h-0 w-full min-w-0 grid-cols-2 gap-0.5"
          }
        >
        <button
          type="button"
          data-unsys-canvas-canvas-dictate-stop
          aria-pressed="true"
          aria-label={UNSYS_CANVAS_DICTATE_STOP_LABEL}
          title={UNSYS_CANVAS_DICTATE_STOP_LABEL}
          onClick={finish}
          className={dictateButtonClass("stop", square, wide, plate, iconOnly)}
        >
          <CommandMark id="dictate" label={UNSYS_CANVAS_DICTATE_LABEL} className={markClass} />
          {showLabel ? (
            plate ? (
              <span className="min-w-0 truncate">{UNSYS_CANVAS_DICTATE_STOP_LABEL}</span>
            ) : (
              UNSYS_CANVAS_DICTATE_STOP_LABEL
            )
          ) : null}
        </button>
        <button
          type="button"
          data-unsys-canvas-canvas-dictate-run
          aria-label={UNSYS_CANVAS_DICTATE_RUN_LABEL}
          title={UNSYS_CANVAS_DICTATE_RUN_LABEL}
          onClick={finishAndRun}
          className={dictateButtonClass("run", square, wide, plate, iconOnly)}
        >
          <CommandMark id="draw" label={UNSYS_CANVAS_DICTATE_RUN_LABEL} className={markClass} />
          {showLabel ? (
            plate ? (
              <span className="min-w-0 truncate">{UNSYS_CANVAS_DICTATE_RUN_LABEL}</span>
            ) : (
              UNSYS_CANVAS_DICTATE_RUN_LABEL
            )
          ) : null}
        </button>
        </div>
      ) : (
        <button
          type="button"
          aria-pressed="false"
          aria-label={UNSYS_CANVAS_DICTATE_LABEL}
          title={UNSYS_CANVAS_DICTATE_LABEL}
          onClick={() => {
            captureRef.current = startUnsysDictateCapture(transcript);
            setDictating(true);
            onActiveChange?.(true);
            onLiveText("");
          }}
          className={dictateButtonClass("idle", square, wide, plate, iconOnly)}
        >
          <CommandMark id="dictate" label={UNSYS_CANVAS_DICTATE_LABEL} className={markClass} />
          {showLabel ? (
            plate ? (
              <span className="min-w-0 truncate">{UNSYS_CANVAS_DICTATE_LABEL}</span>
            ) : (
              UNSYS_CANVAS_DICTATE_LABEL
            )
          ) : null}
        </button>
      )}
    </div>
  );
}
