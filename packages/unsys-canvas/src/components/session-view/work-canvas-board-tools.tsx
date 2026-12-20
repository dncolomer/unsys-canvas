"use client";

import {
  CommandMark,
  UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";
import { WorkCanvasBookmarkButton } from "@/components/excalidraw-canvas/work-canvas-bookmark-button";
import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import {
  UNSYS_CANVAS_AUTO_DICTATION_DENIED,
  UNSYS_CANVAS_AUTO_DICTATION_LABEL,
  UNSYS_CANVAS_AUTO_DICTATION_LISTENING,
  UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED,
} from "@/lib/work-canvas/work-canvas-auto-dictation";
import { UNSYS_CANVAS_FOCUS_LATEST_LABEL } from "@/lib/work-canvas/work-canvas-focus-latest";

/**
 * Map, Latest, Bookmarks, and Auto-dictation. Lives in the Commands sidebar
 * now that the bottom prompt box is gone.
 */
export function WorkCanvasBoardTools({
  collapsed = false,
  inert = false,
}: {
  collapsed?: boolean;
  inert?: boolean;
}) {
  const bridge = useCanvasCommandApi();
  const board = bridge?.board;
  if (!board) return null;
  const disabled = inert;
  const mapLabel = board.mapEnabled ? "Hide mini-map" : "Show mini-map";
  const latestLabel = board.focusLatestEnabled ? "Show the full board" : UNSYS_CANVAS_FOCUS_LATEST_LABEL;
  const autoTitle = board.autoDictationUnsupported
    ? UNSYS_CANVAS_AUTO_DICTATION_UNSUPPORTED
    : board.autoDictationDenied
      ? UNSYS_CANVAS_AUTO_DICTATION_DENIED
      : UNSYS_CANVAS_AUTO_DICTATION_LABEL;

  if (collapsed) {
    return (
      <div
        data-unsys-canvas-board-tools
        className="mt-1 flex flex-col items-center gap-0.5 border-t border-white/20 px-1 pt-1"
      >
        <button
          type="button"
          data-unsys-canvas-minimap-toggle
          aria-pressed={board.mapEnabled}
          aria-label={mapLabel}
          title={mapLabel}
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            board.toggleMap();
          }}
          className={`${UNSYS_CANVAS_COMMAND_STRIPE_CLASS}${board.mapEnabled ? " border-white bg-neutral-900" : ""}`}
        >
          <CommandMark id="minimap" className={UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS} />
        </button>
        <button
          type="button"
          data-unsys-canvas-focus-latest-toggle
          aria-pressed={board.focusLatestEnabled}
          aria-label={latestLabel}
          title={latestLabel}
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            board.toggleFocusLatest();
          }}
          className={`${UNSYS_CANVAS_COMMAND_STRIPE_CLASS}${board.focusLatestEnabled ? " border-white bg-neutral-900" : ""}`}
        >
          <CommandMark id="focus" className={UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS} />
        </button>
        <WorkCanvasBookmarkButton
          bookmarks={board.bookmarks}
          canGoBack={board.canGoBack}
          onSaveNext={board.saveNextBookmark}
          onJump={board.jumpBookmark}
          onRename={board.renameBookmark}
          onDelete={board.deleteBookmark}
          onBack={board.backBookmark}
          disabled={disabled}
        />
        <label
          data-unsys-canvas-auto-dictation
          title={autoTitle}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-white/35 bg-black"
        >
          <input
            type="checkbox"
            data-unsys-canvas-auto-dictation-input
            checked={board.autoDictation}
            disabled={disabled}
            onChange={(event) => {
              if (disabled) return;
              board.setAutoDictation(event.target.checked);
            }}
            className="h-3 w-3 accent-white"
            aria-label={UNSYS_CANVAS_AUTO_DICTATION_LABEL}
          />
        </label>
      </div>
    );
  }

  return (
    <div
      data-unsys-canvas-board-tools
      className="relative z-20 mt-1 flex min-h-0 shrink-0 flex-col gap-0.5 overflow-visible border-t border-white/20 px-1.5 py-1.5"
    >
      <div className="px-0.5 pb-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-white/45">
        Board
      </div>
      <button
        type="button"
        data-unsys-canvas-minimap-toggle
        aria-pressed={board.mapEnabled}
        aria-label={mapLabel}
        title={mapLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          board.toggleMap();
        }}
        className={`${UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}${board.mapEnabled ? " border-white bg-neutral-900" : ""}`}
      >
        <CommandMark id="minimap" className={UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS} />
        <span className="min-w-0 truncate">Map</span>
      </button>
      <button
        type="button"
        data-unsys-canvas-focus-latest-toggle
        aria-pressed={board.focusLatestEnabled}
        aria-label={latestLabel}
        title={latestLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          board.toggleFocusLatest();
        }}
        className={`${UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}${board.focusLatestEnabled ? " border-white bg-neutral-900" : ""}`}
      >
        <CommandMark id="focus" className={UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS} />
        <span className="min-w-0 truncate">{UNSYS_CANVAS_FOCUS_LATEST_LABEL}</span>
      </button>
      <div className="flex items-center gap-1.5">
        <WorkCanvasBookmarkButton
          bookmarks={board.bookmarks}
          canGoBack={board.canGoBack}
          onSaveNext={board.saveNextBookmark}
          onJump={board.jumpBookmark}
          onRename={board.renameBookmark}
          onDelete={board.deleteBookmark}
          onBack={board.backBookmark}
          disabled={disabled}
        />
        <span className="min-w-0 truncate font-mono text-[11px] text-white/80">Bookmarks</span>
      </div>
      <label
        data-unsys-canvas-auto-dictation
        title={autoTitle}
        className="flex w-full min-w-0 cursor-pointer flex-col gap-0.5 border border-white/35 bg-black px-1.5 py-1.5 font-mono text-[11px] leading-tight text-white/80"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <input
            type="checkbox"
            data-unsys-canvas-auto-dictation-input
            checked={board.autoDictation}
            disabled={disabled}
            onChange={(event) => {
              if (disabled) return;
              board.setAutoDictation(event.target.checked);
            }}
            className="h-3 w-3 shrink-0 accent-white"
          />
          <span className="min-w-0">{UNSYS_CANVAS_AUTO_DICTATION_LABEL}</span>
        </span>
        {board.autoDictationListening ? (
          <span data-unsys-canvas-auto-dictation-listening className="pl-5 text-[10px] leading-snug text-white/55">
            {UNSYS_CANVAS_AUTO_DICTATION_LISTENING}
          </span>
        ) : null}
        {board.autoDictationDenied ? (
          <span data-unsys-canvas-auto-dictation-denied className="pl-5 text-[10px] leading-snug text-white/45">
            {UNSYS_CANVAS_AUTO_DICTATION_DENIED}
          </span>
        ) : null}
      </label>
    </div>
  );
}
