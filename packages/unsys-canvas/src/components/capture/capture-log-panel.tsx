"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  UNSYS_CANVAS_CAPTURE_DOCS_URL,
  UNSYS_CANVAS_CAPTURE_LOG_SHORTCUT,
  type UnsysCanvasCaptureRuntimeSnapshot,
} from "@/lib/capture/types";
import { truncateCaptureHash } from "@/lib/capture/hash-chain";
import { formatCaptureClock, summarizeCaptureEvent } from "@/lib/capture/summarize";
import type { UnsysCanvasCaptureRecorder } from "@/lib/capture/recorder";

const emptySnapshot: UnsysCanvasCaptureRuntimeSnapshot = {
  enabled: false,
  sessionId: null,
  eventCount: 0,
  label: "",
  schemaLabel: "None (raw events only)",
  modelId: "",
  storageError: null,
  tail: [],
};

export function UnsysCanvasCaptureLogPanel({
  open,
  onClose,
  recorder,
  onOpenSettings,
}: {
  open: boolean;
  onClose: () => void;
  recorder: UnsysCanvasCaptureRecorder | null;
  onOpenSettings?: () => void;
}) {
  const subscribe = useCallback(
    (listen: () => void) => {
      if (!open || !recorder) return () => {};
      return recorder.subscribe(listen);
    },
    [open, recorder],
  );
  const getSnapshot = useCallback(() => {
    if (!open) return emptySnapshot;
    return recorder?.getSnapshot() ?? emptySnapshot;
  }, [open, recorder]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => emptySnapshot);
  const scroller = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [open, snapshot.tail.length, snapshot.eventCount]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <aside
      data-unsys-canvas-capture-log
      role="dialog"
      aria-modal="true"
      aria-label="Capture log"
      className="absolute bottom-0 right-0 top-0 z-[70] flex w-[min(22rem,100%)] flex-col border-l border-white/30 bg-black text-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/20 px-3 py-2">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">Capture log</h2>
        <button
          type="button"
          data-unsys-canvas-capture-log-close
          onClick={onClose}
          className="border border-white/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/80 hover:border-white hover:text-white"
        >
          Close
        </button>
      </div>
      <div className="border-b border-white/20 px-3 py-2 font-mono text-[10px] leading-snug text-white/70">
        <p data-unsys-canvas-capture-log-status>
          {snapshot.enabled ? "Capture is on. Work is stored in this browser." : "Capture is off."}
        </p>
        {snapshot.enabled ? (
          <>
            <p data-unsys-canvas-capture-log-schema>Schema: {snapshot.schemaLabel}</p>
            <p data-unsys-canvas-capture-log-model>Model: {snapshot.modelId || "Not set"}</p>
            <p data-unsys-canvas-capture-log-session>
              Session {snapshot.sessionId ?? "—"} · {snapshot.eventCount} events
            </p>
          </>
        ) : (
          <p>
            <button
              type="button"
              data-unsys-canvas-capture-log-settings
              className="underline decoration-white/40 underline-offset-2 hover:text-white"
              onClick={() => {
                onOpenSettings?.();
                onClose();
              }}
            >
              Open Data capture settings
            </button>
          </p>
        )}
        <p className="mt-1 text-white/40">
          {UNSYS_CANVAS_CAPTURE_LOG_SHORTCUT}.{" "}
          <a
            href={UNSYS_CANVAS_CAPTURE_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-white/30 underline-offset-2"
          >
            What should a schema look like?
          </a>
        </p>
      </div>
      <div ref={scroller} data-unsys-canvas-capture-log-tail className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {snapshot.enabled && snapshot.tail.length === 0 ? (
          <p className="px-1 font-mono text-[10px] text-white/45">No events yet.</p>
        ) : null}
        <ol className="flex flex-col gap-1">
          {snapshot.tail.map((event) => (
            <li
              key={`${event.seq}-${event.hash}`}
              data-unsys-canvas-capture-log-row={event.type}
              className="border border-white/15 px-1.5 py-1 font-mono text-[10px] leading-snug"
            >
              <div className="flex items-baseline justify-between gap-2 text-white/45">
                <span>{formatCaptureClock(event.ts)}</span>
                <span title={event.hash}>{truncateCaptureHash(event.hash)}</span>
              </div>
              <div className="text-white/90">{event.type}</div>
              <div className="text-white/55">{summarizeCaptureEvent(event)}</div>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
