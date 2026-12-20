"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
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
import { cleanUnsysCanvasDictation } from "@/lib/work-canvas/work-canvas-speech-clean";
import {
  completeUnsysCanvasSlashDraft,
  parseUnsysCanvasSlashInput,
  unsysCanvasSlashCatalog,
} from "@/lib/work-canvas/work-canvas-slash";
import { useExtraCommands } from "@/components/extra-commands-context";
import { useSpatialToolsApi } from "@/components/session-view/spatial-tools-context";
import {
  UNSYS_CANVAS_PROMPT_DOCK_FALLBACK_BOTTOM_PX,
  UNSYS_CANVAS_PROMPT_DOCK_GAP_PX,
  UNSYS_CANVAS_PROMPT_DOCK_LEFT_SELECTOR,
  UNSYS_CANVAS_PROMPT_DOCK_PREFERRED_MAX_WIDTH_PX,
  UNSYS_CANVAS_PROMPT_DOCK_RIGHT_SELECTOR,
  UNSYS_CANVAS_PROMPT_PANEL_CLEARANCE_VAR,
  unsysCanvasPromptDockMetrics,
  unsysCanvasPromptPanelClearancePx,
} from "@/lib/work-canvas/work-canvas-chrome";

function boxOf(el: Element | null): { left: number; right: number; top: number; bottom: number } | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
}

function visibleBoxOf(el: Element | null): { left: number; right: number; top: number; bottom: number } | null {
  if (!el || !(el instanceof HTMLElement)) return boxOf(el);
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
}

function boxesOf(host: ParentNode, selector: string) {
  return [...host.querySelectorAll(selector)].map(visibleBoxOf).filter((box): box is NonNullable<typeof box> => Boolean(box));
}

function usePromptDockLayout(rootRef: { current: HTMLDivElement | null }) {
  const [layout, setLayout] = useState({
    bottom: UNSYS_CANVAS_PROMPT_DOCK_FALLBACK_BOTTOM_PX,
    maxWidth: UNSYS_CANVAS_PROMPT_DOCK_PREFERRED_MAX_WIDTH_PX,
    padLeft: UNSYS_CANVAS_PROMPT_DOCK_GAP_PX,
    padRight: UNSYS_CANVAS_PROMPT_DOCK_GAP_PX,
  });
  useEffect(() => {
    const measure = () => {
      const root = rootRef.current;
      const host = (root?.closest("[data-unsys-canvas-host]") ??
        document.querySelector("[data-unsys-canvas-host]")) as HTMLElement | null;
      if (!host) return;
      const hostBox = boxOf(host);
      if (!hostBox) return;
      const next = unsysCanvasPromptDockMetrics({
        host: hostBox,
        leftGuards: boxesOf(host, UNSYS_CANVAS_PROMPT_DOCK_LEFT_SELECTOR),
        rightGuards: boxesOf(host, UNSYS_CANVAS_PROMPT_DOCK_RIGHT_SELECTOR),
      });
      setLayout((prev) =>
        prev.bottom === next.bottom &&
        prev.maxWidth === next.maxWidth &&
        prev.padLeft === next.padLeft &&
        prev.padRight === next.padRight
          ? prev
          : next,
      );
    };
    measure();
    const host = (rootRef.current?.closest("[data-unsys-canvas-host]") ??
      document.querySelector("[data-unsys-canvas-host]")) as HTMLElement | null;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (host && ro) ro.observe(host);
    window.addEventListener("resize", measure);
    const timer = window.setInterval(measure, 400);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
      window.clearInterval(timer);
    };
  }, [rootRef]);
  return layout;
}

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
  const [slashIndex, setSlashIndex] = useState(0);
  const extras = useExtraCommands();
  const spatial = useSpatialToolsApi();
  const slashCatalog = unsysCanvasSlashCatalog({ extras, features: spatial?.features });
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const captureRef = useRef<UnsysDictateCapture | null>(null);
  const typedPrefixRef = useRef("");
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dockStartRef = useRef<HTMLDivElement>(null);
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
  const layout = usePromptDockLayout(rootRef);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const dock = dockStartRef.current;
    if (!frame) return;
    const chipEl = frame.querySelector("[data-unsys-canvas-prompt-chip]");
    const form = frame.querySelector("form");
    const overlayTop =
      (chipEl as HTMLElement | null)?.getBoundingClientRect().top ??
      form?.getBoundingClientRect().top ??
      dock?.getBoundingClientRect().top;
    const dockTop = dock?.getBoundingClientRect().top ?? overlayTop;
    if (overlayTop == null || dockTop == null) return;
    const clearance = unsysCanvasPromptPanelClearancePx({ dockTop, overlayTop });
    frame.style.setProperty(UNSYS_CANVAS_PROMPT_PANEL_CLEARANCE_VAR, `${clearance}px`);
  }, [context, layout.bottom, layout.maxWidth]);

  const applyCapture = (nextTranscript: string) => {
    if (!captureRef.current) return;
    const advanced = advanceUnsysDictateCapture(captureRef.current, nextTranscript);
    captureRef.current = advanced.capture;
    const spoken = cleanUnsysCanvasDictation(advanced.text, selectedElements);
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

  const slashDraft = parseUnsysCanvasSlashInput(text, slashCatalog);
  const slashTokenClosed = slashDraft.slash && /\s/.test(String(text).trimStart().slice(1));
  const slashOpen = Boolean(
    slashDraft.slash && !slashTokenClosed && slashDraft.suggestions.length && !disabled,
  );
  const slashHighlight = slashDraft.suggestions[Math.min(slashIndex, Math.max(0, slashDraft.suggestions.length - 1))] ?? null;

  const runSlash = (entry: (typeof slashDraft.suggestions)[number], rest = slashDraft.rest) => {
    if (spatial?.runSlash(entry.id, rest)) {
      setText("");
      typedPrefixRef.current = "";
      setSlashIndex(0);
      return;
    }
    const next = rest ? `/${entry.slash} ${rest}` : `/${entry.slash}`;
    const selected = context?.kind === "selection" ? [...selectedElements] : [];
    onSubmit(next, { selected, keepQuestion });
    setText("");
    typedPrefixRef.current = "";
    setSlashIndex(0);
  };

  const submit = () => {
    const next = text.trim();
    if (!next || disabled || askInFlight > 0) return;
    if (slashOpen && slashHighlight) {
      runSlash(slashHighlight);
      return;
    }
    if (slashDraft.slash && slashDraft.exactId && spatial?.runSlash(slashDraft.exactId, slashDraft.rest)) {
      setText("");
      typedPrefixRef.current = "";
      return;
    }
    if (dictating) stopMic();
    const selected = context?.kind === "selection" ? [...selectedElements] : [];
    onSubmit(next, { selected, keepQuestion });
    setText("");
    typedPrefixRef.current = "";
    setChipDismissed(false);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((index) => Math.min(slashDraft.suggestions.length - 1, index + 1));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((index) => Math.max(0, index - 1));
        return;
      }
      if (event.key === "Tab" && slashHighlight) {
        event.preventDefault();
        setText(completeUnsysCanvasSlashDraft(text, slashHighlight));
        setSlashIndex(0);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey && slashHighlight) {
        event.preventDefault();
        runSlash(slashHighlight);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setText("");
        return;
      }
    }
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

  const shellStyle: CSSProperties = {
    bottom: layout.bottom,
    paddingLeft: layout.padLeft,
    paddingRight: layout.padRight,
  };

  return (
    <div
      ref={rootRef}
      data-unsys-canvas-prompt
      data-unsys-canvas-prompt-layout
      className="pointer-events-none absolute inset-x-0 z-40 flex justify-center overflow-visible"
      style={shellStyle}
    >
      <div
        ref={frameRef}
        data-unsys-canvas-prompt-frame
        className="relative w-full font-mono text-white"
        style={{ maxWidth: layout.maxWidth }}
      >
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
            ref={dockStartRef}
            data-unsys-canvas-prompt-dock
            className="relative flex shrink-0 items-center gap-1 self-center"
          >
            {dockStart}
          </div>
        ) : null}
        <div
          data-unsys-canvas-prompt-field
          className="relative min-w-0 flex-1 border border-white/35 bg-neutral-950 focus-within:border-white"
        >
          <textarea
            ref={inputRef}
            data-unsys-canvas-prompt-input
            rows={1}
            value={text}
            disabled={disabled}
            placeholder={UNSYS_CANVAS_PROMPT_PLACEHOLDER}
            onChange={(event) => {
              setText(event.target.value);
              setSlashIndex(0);
            }}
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
        {spatial?.scopeLocked && spatial.features.region ? (
          <div data-unsys-canvas-region-chip className="flex items-center gap-1.5 text-[11px] text-white/70">
            <span>Region locked ({spatial.scopedCount})</span>
            <button type="button" className="underline decoration-white/30 hover:text-white" onClick={spatial.unlockScope}>
              Unlock
            </button>
          </div>
        ) : spatial?.regionMode ? (
          <div className="text-[11px] text-white/55">Drag a box to lock a region</div>
        ) : null}
        {spatial?.features.ghosts && spatial.ghostCount > 0 ? (
          <div data-unsys-canvas-ghost-actions className="flex items-center gap-2 text-[11px]">
            <button type="button" className="underline decoration-white/30 text-white/80 hover:text-white" onClick={spatial.acceptGhosts}>
              Accept ghosts
            </button>
            <button type="button" className="underline decoration-white/30 text-white/80 hover:text-white" onClick={spatial.dismissGhosts}>
              Dismiss
            </button>
          </div>
        ) : null}
      </form>
      {slashOpen ? (
        <ul
          data-unsys-canvas-slash
          className="pointer-events-auto absolute bottom-full left-0 z-50 mb-1 max-h-56 w-full overflow-auto border border-white/45 bg-black py-1 font-mono text-[12px] text-white"
        >
          {slashDraft.suggestions.map((entry, index) => {
            const active = entry === slashHighlight || index === slashIndex;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  data-unsys-canvas-slash-item={entry.id}
                  className={`flex w-full items-start justify-between gap-2 px-2 py-1 text-left ${
                    active ? "bg-white text-black" : "text-white/85 hover:bg-white/10"
                  }`}
                  onMouseEnter={() => setSlashIndex(index)}
                  onClick={() => runSlash(entry)}
                >
                  <span>
                    /{entry.slash}
                    <span className={`ml-2 ${active ? "text-black/70" : "text-white/45"}`}>{entry.label}</span>
                  </span>
                  <span className={`shrink-0 text-[10px] uppercase tracking-wider ${active ? "text-black/55" : "text-white/40"}`}>
                    {entry.kind === "selection" ? "selection" : "tool"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      </div>
    </div>
  );
}
