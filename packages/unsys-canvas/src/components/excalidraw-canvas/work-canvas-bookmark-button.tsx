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
import { unsysCanvasPromptPanelOffsetLeftPx } from "@/lib/work-canvas/work-canvas-chrome";

const SMALL_BUTTON_CLASS =
  "border border-white/35 bg-black px-1.5 py-0.5 font-mono text-[10px] text-white/85 hover:border-white hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/35";

/**
 * Bookmarks toggle inside the bottom prompt widget. Everything the Alt shortcuts
 * do, without key combos: save the current view in the next free slot, jump,
 * rename, delete, and go back. The list opens above the widget.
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
}: {
  bookmarks: readonly UnsysCanvasBookmark[];
  canGoBack: boolean;
  onSaveNext: (name?: string) => unknown;
  onJump: (slot: number) => void;
  onRename: (slot: number, name: string) => void;
  onDelete: (slot: number) => void;
  onBack: () => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ slot: number; value: string } | null>(null);
  const [offsetLeft, setOffsetLeft] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const full = bookmarks.length >= UNSYS_CANVAS_BOOKMARK_SLOTS.length;

  const setOpen = (next: boolean) => {
    setOpenState(next);
    if (!next) setEditing(null);
    onOpenChange?.(next);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = rootRef.current;
    if (!anchor) return;
    const place = () => {
      const dock = anchor.closest("[data-unsys-canvas-prompt-frame]");
      const panel = anchor.querySelector("[data-unsys-canvas-bookmark-popover]");
      if (!dock) return;
      const next = unsysCanvasPromptPanelOffsetLeftPx({
        dockLeft: dock.getBoundingClientRect().left,
        anchorLeft: anchor.getBoundingClientRect().left,
        panelWidth: panel?.getBoundingClientRect().width || 288,
        viewportWidth: window.innerWidth,
      });
      setOffsetLeft((prev) => (prev === next ? prev : next));
    };
    place();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(anchor);
    const dock = anchor.closest("[data-unsys-canvas-prompt-frame]");
    if (dock) ro?.observe(dock);
    const panel = anchor.querySelector("[data-unsys-canvas-bookmark-popover]");
    if (panel) ro?.observe(panel);
    window.addEventListener("resize", place);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpenState(false);
        setEditing(null);
        onOpenChange?.(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenState(false);
        setEditing(null);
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

  const save = () => {
    if (full) return;
    onSaveNext(name.trim() || undefined);
    setName("");
  };

  return (
    <div ref={rootRef} data-unsys-canvas-bookmark-root className="relative">
      <button
        type="button"
        data-unsys-canvas-bookmark-button
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Bookmarks"
        title="Bookmarks: save this view, jump to a saved one, or go back"
        onClick={() => setOpen(!open)}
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
          className="pointer-events-auto absolute bottom-full z-[60] w-72 border border-white bg-black p-3 text-white shadow-lg"
          style={{
            marginBottom: "var(--unsys-canvas-prompt-panel-clearance, 2.75rem)",
            left: offsetLeft,
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <div className="flex items-stretch gap-1.5">
            <input
              type="text"
              data-unsys-canvas-bookmark-name
              value={name}
              maxLength={40}
              placeholder="Name (optional)"
              aria-label="Bookmark name"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") save();
              }}
              className="min-w-0 flex-1 border border-white/35 bg-black px-1.5 py-1 font-mono text-[11px] text-white placeholder:text-white/40 focus:border-white focus:outline-none"
            />
            <button
              type="button"
              data-unsys-canvas-bookmark-save
              disabled={full}
              onClick={save}
              className={SMALL_BUTTON_CLASS}
            >
              Bookmark this view
            </button>
          </div>
          {full ? (
            <p className="mt-1.5 font-mono text-[10px] text-white/60">All 9 slots are used. Delete one to save another.</p>
          ) : null}
          {bookmarks.length ? (
            <ul data-unsys-canvas-bookmark-list className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto">
              {bookmarks.map((bookmark) => {
                const keys = unsysCanvasBookmarkShortcutLabels(bookmark.slot);
                const isEditing = editing?.slot === bookmark.slot;
                return (
                  <li
                    key={bookmark.id}
                    data-unsys-canvas-bookmark-row={bookmark.slot}
                    className="flex items-center gap-1.5 border border-white/20 px-1.5 py-1"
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
                        className="min-w-0 flex-1 border border-white/50 bg-black px-1 py-0.5 font-mono text-[11px] text-white focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        data-unsys-canvas-bookmark-jump={bookmark.slot}
                        title={`Jump to this view (${keys.jump})`}
                        onClick={() => onJump(bookmark.slot)}
                        className="min-w-0 flex-1 truncate text-left font-mono text-[11px] text-white hover:underline"
                      >
                        <span className="mr-1.5 text-white/50">{bookmark.slot}</span>
                        {bookmark.name}
                      </button>
                    )}
                    <kbd
                      title={`Save over this slot: ${keys.save}`}
                      className="shrink-0 font-mono text-[9px] text-white/50"
                    >
                      {keys.jump}
                    </kbd>
                    <button
                      type="button"
                      data-unsys-canvas-bookmark-rename={bookmark.slot}
                      aria-label={`Rename ${bookmark.name}`}
                      title="Rename"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setEditing({ slot: bookmark.slot, value: bookmark.name })}
                      className={SMALL_BUTTON_CLASS}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      data-unsys-canvas-bookmark-delete={bookmark.slot}
                      aria-label={`Delete ${bookmark.name}`}
                      title="Delete"
                      onClick={() => onDelete(bookmark.slot)}
                      className={SMALL_BUTTON_CLASS}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 font-mono text-[10px] text-white/60">No bookmarks yet. Move to a view you want to return to, then save it.</p>
          )}
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              data-unsys-canvas-bookmark-back
              disabled={!canGoBack}
              onClick={onBack}
              className={SMALL_BUTTON_CLASS}
              title="Return to where you were before the last jump (Alt+0)"
            >
              Back
            </button>
            <span className="font-mono text-[9px] text-white/45">Alt+Shift+1–9 save · Alt+1–9 jump · Alt+0 back</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
