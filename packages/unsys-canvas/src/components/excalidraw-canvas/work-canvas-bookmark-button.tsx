"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import {
  UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS,
  UNSYS_CANVAS_DOCK_ICON_CLASS,
} from "@/components/excalidraw-canvas/work-canvas-dock-icons";
import {
  UNSYS_CANVAS_BOOKMARK_SLOTS,
  unsysCanvasBookmarkShortcutLabels,
  type UnsysCanvasBookmark,
} from "@/lib/work-canvas/work-canvas-bookmarks";

const GHOST_ACTION_CLASS =
  "rounded-none px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-white/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-30";

type BookmarkHandlers = {
  bookmarks: readonly UnsysCanvasBookmark[];
  canGoBack: boolean;
  onSaveNext: (name?: string) => unknown;
  onJump: (slot: number) => void;
  onRename: (slot: number, name: string) => void;
  onDelete: (slot: number) => void;
  onBack: () => void;
  disabled?: boolean;
};

/**
 * Inline bookmarks for the Board section: jump from the list, add a view,
 * and rename / delete / back on hover.
 */
export function WorkCanvasBookmarkList({
  bookmarks,
  canGoBack,
  onSaveNext,
  onJump,
  onRename,
  onDelete,
  onBack,
  disabled = false,
  saveLabel = "Add bookmark",
  compact = false,
}: BookmarkHandlers & { saveLabel?: string; compact?: boolean }) {
  const [editing, setEditing] = useState<{ slot: number; value: string } | null>(null);
  const full = bookmarks.length >= UNSYS_CANVAS_BOOKMARK_SLOTS.length;

  return (
    <div data-unsys-canvas-bookmark-panel className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          data-unsys-canvas-bookmark-save
          disabled={disabled || full}
          onClick={() => {
            if (disabled || full) return;
            onSaveNext();
          }}
          className="min-w-0 flex-1 border border-white/25 bg-transparent px-2 py-1.5 text-left font-mono text-[11px] text-white/80 hover:border-white/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saveLabel}
        </button>
        {canGoBack ? (
          <button
            type="button"
            data-unsys-canvas-bookmark-back
            disabled={disabled}
            onClick={() => {
              if (disabled) return;
              onBack();
            }}
            title="Return to where you were before the last jump (Alt+0)"
            className="shrink-0 px-1.5 py-1.5 font-mono text-[10px] text-white/45 hover:text-white disabled:opacity-40"
          >
            Back
          </button>
        ) : (
          <button
            type="button"
            data-unsys-canvas-bookmark-back
            disabled
            title="Return to where you were before the last jump (Alt+0)"
            className="hidden"
          >
            Back
          </button>
        )}
      </div>
      {full ? (
        <p className="font-mono text-[10px] leading-snug text-white/45">All 9 slots are used. Delete one to save another.</p>
      ) : null}
      {bookmarks.length ? (
        <ul data-unsys-canvas-bookmark-list className={compact ? "flex max-h-56 flex-col gap-0.5 overflow-y-auto" : "flex flex-col gap-0.5"}>
          {bookmarks.map((bookmark) => {
            const keys = unsysCanvasBookmarkShortcutLabels(bookmark.slot);
            const isEditing = editing?.slot === bookmark.slot;
            return (
              <li
                key={bookmark.id}
                data-unsys-canvas-bookmark-row={bookmark.slot}
                className="group flex min-w-0 items-center gap-1 px-0.5 py-0.5 hover:bg-white/[0.04]"
              >
                {isEditing ? (
                  <input
                    type="text"
                    autoFocus
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label={`Rename bookmark ${bookmark.slot}`}
                    data-unsys-canvas-bookmark-rename-input
                    value={editing.value}
                    maxLength={40}
                    onChange={(event) => setEditing({ slot: bookmark.slot, value: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        onRename(bookmark.slot, editing.value);
                        setEditing(null);
                      } else if (event.key === "Escape") {
                        event.stopPropagation();
                        setEditing(null);
                      }
                    }}
                    onBlur={() => {
                      onRename(bookmark.slot, editing.value);
                      setEditing(null);
                    }}
                    className="min-w-0 flex-1 border-b border-white/40 bg-transparent px-0.5 py-0.5 font-mono text-[11px] text-white focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    data-unsys-canvas-bookmark-jump={bookmark.slot}
                    title={`Jump to this view (${keys.jump})`}
                    disabled={disabled}
                    onClick={() => onJump(bookmark.slot)}
                    className="min-w-0 flex-1 truncate text-left font-mono text-[11px] leading-snug text-white/85 hover:text-white disabled:opacity-40"
                  >
                    <span className="mr-1.5 font-mono text-[10px] text-white/35">{bookmark.slot}</span>
                    {bookmark.name}
                  </button>
                )}
                <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    type="button"
                    data-unsys-canvas-bookmark-rename={bookmark.slot}
                    aria-label={`Rename ${bookmark.name}`}
                    title="Rename"
                    disabled={disabled}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setEditing({ slot: bookmark.slot, value: bookmark.name })}
                    className={GHOST_ACTION_CLASS}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    data-unsys-canvas-bookmark-delete={bookmark.slot}
                    aria-label={`Delete ${bookmark.name}`}
                    title="Delete"
                    disabled={disabled}
                    onClick={() => onDelete(bookmark.slot)}
                    className={GHOST_ACTION_CLASS}
                  >
                    ×
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-0.5 font-mono text-[10px] leading-snug text-white/40">
          No bookmarks yet. Move to a view you want to return to, then add it.
        </p>
      )}
    </div>
  );
}

/**
 * Icon-only bookmarks for the collapsed rail. The list is position:fixed so
 * the stripe cannot clip it.
 */
export function WorkCanvasBookmarkButton({
  bookmarks,
  canGoBack,
  onSaveNext,
  onJump,
  onRename,
  onDelete,
  onBack,
  onOpenChange,
  disabled = false,
}: BookmarkHandlers & { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpenState] = useState(false);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = rootRef.current;
    if (!anchor) return;
    const place = () => {
      const panel = anchor.querySelector("[data-unsys-canvas-bookmark-popover]");
      const rect = anchor.getBoundingClientRect();
      const width = panel?.getBoundingClientRect().width || 240;
      const height = panel?.getBoundingClientRect().height || 240;
      const pad = 8;
      let left = rect.right + pad;
      let top = rect.top;
      if (left + width > window.innerWidth - pad) {
        left = Math.max(pad, rect.left - width - pad);
      }
      if (top + height > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - height - pad);
      }
      setPanelPos((prev) => (prev.top === top && prev.left === left ? prev : { top, left }));
    };
    place();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(anchor);
    const panel = anchor.querySelector("[data-unsys-canvas-bookmark-popover]");
    if (panel) ro?.observe(panel);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpenState(false);
        onOpenChange?.(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenState(false);
        onOpenChange?.(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={rootRef} data-unsys-canvas-bookmark-root className="relative">
      <button
        type="button"
        data-unsys-canvas-bookmark-button
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Bookmarks"
        title="Bookmarks: save this view, jump to a saved one, or go back"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen(!open);
        }}
        className={open ? UNSYS_CANVAS_DOCK_ICON_ACTIVE_CLASS : UNSYS_CANVAS_DOCK_ICON_CLASS}
      >
        <CommandMark id="bookmark" className="h-3.5 w-3.5" />
        {bookmarks.length ? (
          <span
            aria-hidden
            data-unsys-canvas-bookmark-count
            className="absolute -right-1 -top-1 min-w-3 bg-white px-0.5 text-center font-mono text-[8px] leading-3 text-neutral-950"
          >
            {bookmarks.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Bookmarks"
          data-unsys-canvas-bookmark-popover
          className="pointer-events-auto fixed z-[80] w-64 border border-white/30 bg-black p-2.5 text-white shadow-lg"
          style={{
            top: panelPos.top,
            left: panelPos.left,
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <WorkCanvasBookmarkList
            bookmarks={bookmarks}
            canGoBack={canGoBack}
            onSaveNext={onSaveNext}
            onJump={onJump}
            onRename={onRename}
            onDelete={onDelete}
            onBack={onBack}
            disabled={disabled}
            saveLabel="Bookmark this view"
            compact
          />
        </div>
      ) : null}
    </div>
  );
}
