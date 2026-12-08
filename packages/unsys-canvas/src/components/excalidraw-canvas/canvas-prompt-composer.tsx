"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import {
  UNSYS_CANVAS_DICTATE_LABEL,
  UNSYS_CANVAS_DICTATE_STOP_LABEL,
  advanceUnsysDictateCapture,
  noteUnsysDictateTranscript,
  startUnsysDictateCapture,
  unsysDictateCaptureText,
  type UnsysDictateCapture,
} from "@/lib/work-canvas/work-canvas-dictate";
import {
  UNSYS_CANVAS_KEEP_QUESTION_LABEL,
  UNSYS_CANVAS_PROMPT_PLACEHOLDER,
  UNSYS_CANVAS_PROMPT_RUN_LABEL,
  readUnsysCanvasKeepQuestionOnCanvas,
  unsysCanvasPromptContext,
  writeUnsysCanvasKeepQuestionOnCanvas,
  type UnsysCanvasPromptContext,
} from "@/lib/work-canvas/work-canvas-prompt";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";

export type CanvasPromptComposerHandle = {
  focus: () => void;
  blur: () => void;
  toggleMic: () => void;
  isFocused: () => boolean;
};

export function CanvasPromptComposer({
  selectedElements,
  dictateTranscript = "",
  dictateListening = false,
  getLiveTranscript,
  onDictateActive,
  askInFlight = 0,
  disabled = false,
  onSubmit,
  handleRef,
  dockStart,
}: {
  selectedElements: readonly UnsysCanvasElement[];
  dictateTranscript?: string;
  dictateListening?: boolean;
  getLiveTranscript?: () => string;
  onDictateActive?: (active: boolean) => void;
  askInFlight?: number;
  disabled?: boolean;
  onSubmit: (text: string, opts: { selected: UnsysCanvasElement[]; keepQuestion: boolean }) => void;
  handleRef?: { current: CanvasPromptComposerHandle | null };
  /** Map and bookmarks toggles. Stay inside the box so the widget is not wider. */
  dockStart?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [keepQuestion, setKeepQuestion] = useState(true);
  const [chipDismissed, setChipDismissed] = useState(false);
  const [dictating, setDictating] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const captureRef = useRef<UnsysDictateCapture | null>(null);
  const typedPrefixRef = useRef("");
  const liveTranscriptRef = useRef(getLiveTranscript);
  liveTranscriptRef.current = getLiveTranscript;
  const onActiveRef = useRef(onDictateActive);
  onActiveRef.current = onDictateActive;

  useEffect(() => {
    setKeepQuestion(readUnsysCanvasKeepQuestionOnCanvas());
  }, []);

  const liveContext = unsysCanvasPromptContext(selectedElements);
  const selectionKey = liveContext.ids.join(",");
  useEffect(() => {
    setChipDismissed(false);
  }, [selectionKey]);
  const context: UnsysCanvasPromptContext | null = chipDismissed
    ? null
    : liveContext;

  const applyCapture = (nextTranscript: string) => {
    if (!captureRef.current) return;
    const advanced = advanceUnsysDictateCapture(captureRef.current, nextTranscript);
    captureRef.current = advanced.capture;
    const spoken = advanced.text;
    const prefix = typedPrefixRef.current;
    setText(prefix && spoken ? `${prefix} ${spoken}` : prefix || spoken);
  };

  useEffect(() => {
    if (!captureRef.current) return;
    applyCapture(liveTranscriptRef.current?.() ?? dictateTranscript);
  }, [dictateTranscript]);

  useEffect(() => {
    if (dictateListening !== false) return;
    if (!captureRef.current && !dictating) return;
    captureRef.current = null;
    setDictating(false);
  }, [dictateListening, dictating]);

  useEffect(() => {
    if (!dictating || !getLiveTranscript) return;
    const tick = window.setInterval(() => {
      if (!captureRef.current) return;
      applyCapture(liveTranscriptRef.current?.() ?? "");
    }, 400);
    return () => window.clearInterval(tick);
  }, [dictating, getLiveTranscript]);

  const stopMic = () => {
    if (!captureRef.current) {
      setDictating(false);
      onActiveRef.current?.(false);
      return;
    }
    const spoken = unsysDictateCaptureText(
      noteUnsysDictateTranscript(
        captureRef.current,
        liveTranscriptRef.current?.() ?? dictateTranscript,
      ),
    );
    captureRef.current = null;
    setDictating(false);
    onActiveRef.current?.(false);
    const prefix = typedPrefixRef.current;
    setText(prefix && spoken ? `${prefix} ${spoken}` : prefix || spoken);
  };

  const startMic = () => {
    typedPrefixRef.current = text.trim();
    captureRef.current = startUnsysDictateCapture(liveTranscriptRef.current?.() ?? dictateTranscript);
    setDictating(true);
    onActiveRef.current?.(true);
    inputRef.current?.focus();
  };

  const toggleMic = () => {
    if (disabled) return;
    if (dictating) stopMic();
    else startMic();
  };

  const submit = () => {
    const next = text.trim();
    if (!next || disabled || askInFlight > 0) return;
    if (dictating) stopMic();
    const selected = context?.kind === "selection" ? [...selectedElements] : [];
    onSubmit(next, { selected, keepQuestion });
    setText("");
    typedPrefixRef.current = "";
    setChipDismissed(false);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      inputRef.current?.blur();
    }
  };

  if (handleRef) {
    handleRef.current = {
      focus: () => inputRef.current?.focus(),
      blur: () => inputRef.current?.blur(),
      toggleMic,
      isFocused: () => document.activeElement === inputRef.current,
    };
  }

  const canRun = Boolean(text.trim()) && !disabled && askInFlight === 0;
  const chip = context;

  return (
    <div
      data-unsys-canvas-prompt
      className="pointer-events-none absolute inset-x-0 bottom-14 z-40 flex justify-center overflow-visible px-3"
    >
      <div data-unsys-canvas-prompt-frame className="relative w-full max-w-2xl font-mono text-white">
        {chip ? (
          <span
            data-unsys-canvas-prompt-chip
            className="pointer-events-auto absolute bottom-full left-0 mb-1 inline-flex max-w-full items-center gap-1 border border-white/45 bg-black px-1.5 py-0.5 text-[11px] text-white/85"
          >
            <span className="min-w-0 truncate">{chip.label}</span>
            <button
              type="button"
              data-unsys-canvas-prompt-chip-clear
              aria-label="Clear prompt context"
              title="Clear prompt context"
              className="shrink-0 px-0.5 text-white/55 hover:text-white"
              onClick={() => setChipDismissed(true)}
            >
              ×
            </button>
          </span>
        ) : null}
        <form
          className="pointer-events-auto flex w-full flex-col gap-1.5 overflow-visible border border-white/45 bg-black p-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
        <div className="flex w-full items-end gap-1.5">
        {dockStart ? (
          <div
            data-unsys-canvas-prompt-dock
            className="relative flex shrink-0 items-center gap-1 self-center"
          >
            {dockStart}
          </div>
        ) : null}
        <div className="relative min-w-0 flex-1 border border-white/35 bg-neutral-950 focus-within:border-white">
          <textarea
            ref={inputRef}
            data-unsys-canvas-prompt-input
            rows={1}
            value={text}
            disabled={disabled}
            placeholder={UNSYS_CANVAS_PROMPT_PLACEHOLDER}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            className="block min-h-9 w-full resize-none border-0 bg-transparent py-1.5 pl-10 pr-[4.5rem] text-[12px] leading-snug text-white placeholder:text-white/35 focus:outline-none disabled:text-neutral-600"
          />
          <button
            type="button"
            data-unsys-canvas-prompt-mic
            data-unsys-canvas-command="dictate"
            aria-pressed={dictating}
            aria-label={dictating ? UNSYS_CANVAS_DICTATE_STOP_LABEL : UNSYS_CANVAS_DICTATE_LABEL}
            title={dictating ? UNSYS_CANVAS_DICTATE_STOP_LABEL : UNSYS_CANVAS_DICTATE_LABEL}
            disabled={disabled}
            onClick={toggleMic}
            className={`absolute bottom-1 left-1 flex h-7 w-7 items-center justify-center border ${
              dictating
                ? "border-white bg-white text-neutral-950"
                : "border-white/45 bg-black text-white hover:border-white"
            } disabled:cursor-not-allowed disabled:border-neutral-800 disabled:text-neutral-600`}
          >
            <CommandMark id="dictate" className="h-3.5 w-3.5" />
          </button>
          <button
            type="submit"
            data-unsys-canvas-prompt-run
            aria-label={UNSYS_CANVAS_PROMPT_RUN_LABEL}
            title={UNSYS_CANVAS_PROMPT_RUN_LABEL}
            disabled={!canRun}
            className="absolute bottom-1 right-1 flex h-7 items-center gap-1 border border-white bg-white px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-950 hover:bg-neutral-200 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-950 disabled:text-neutral-600"
          >
            <CommandMark id="commit" className="h-3.5 w-3.5" />
            {UNSYS_CANVAS_PROMPT_RUN_LABEL}
          </button>
        </div>
        </div>
        <label
          data-unsys-canvas-prompt-keep
          className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-white/75"
        >
          <input
            type="checkbox"
            data-unsys-canvas-prompt-keep-input
            checked={keepQuestion}
            onChange={(event) => {
              const next = event.target.checked;
              setKeepQuestion(next);
              writeUnsysCanvasKeepQuestionOnCanvas(next);
            }}
            className="h-3 w-3 accent-white"
          />
          {UNSYS_CANVAS_KEEP_QUESTION_LABEL}
        </label>
      </form>
      </div>
    </div>
  );
}
