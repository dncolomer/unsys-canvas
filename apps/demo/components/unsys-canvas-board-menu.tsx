"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CanvasInviteButton,
  CommandMark,
  type UnsysCanvasTopRightContext,
} from "unsys-canvas";
import {
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHref,
  unsysCanvasDirectoryHref,
  type UnsysCanvasBoard,
} from "@/lib/unsys-canvas-boards";
import { confirmDeleteUnsysCanvasBoard } from "@/lib/unsys-canvas-saved-boards";
import type { UnsysCanvasAutosave } from "@/lib/use-unsys-canvas-autosave";

/**
 * Floating top-right menu for the demo board: a board title chip next to Invite.
 * There is no Save button. The open board is saved on this device after a pause
 * in editing, and a quiet "Saved" hint says so. The chip opens a dropdown to
 * rename, duplicate, start a new board and switch between saved boards.
 */

export type UnsysCanvasBoardMenuProps = {
  context: UnsysCanvasTopRightContext;
  autosave: UnsysCanvasAutosave;
};

const BTN =
  "flex h-8 shrink-0 items-center gap-1.5 px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90 hover:bg-neutral-900 hover:text-white";
const FRAME = "border border-white/45 bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]";
const PANEL =
  "absolute right-0 top-full z-50 mt-1.5 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-3 border border-white/35 bg-black p-3 shadow-[0_12px_32px_rgba(0,0,0,0.5)]";
const LABEL = "font-mono text-[10px] uppercase tracking-wider text-white/60";
const ROW =
  "flex w-full items-center gap-2 px-2 py-1.5 text-left font-mono text-[11px] uppercase tracking-[0.12em] text-white/85 hover:bg-neutral-900 hover:text-white";

function Caret({ open }: { open?: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className={`h-3 w-3 shrink-0 ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  );
}

/** Closes a popover on outside press and on Escape. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && event.target instanceof Node && !ref.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const toggle = useCallback(() => setOpen((cur) => !cur), []);
  return { open, setOpen, toggle, ref };
}

function SavedHint({ status }: { status: UnsysCanvasAutosave["status"] }) {
  const shown = status === "saved" || status === "error";
  return (
    <span
      data-unsys-canvas-autosave-status={status}
      aria-live="polite"
      className={`pointer-events-none hidden whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.14em] transition-opacity duration-500 min-[1440px]:inline ${
        shown ? "opacity-80" : "opacity-0"
      } ${status === "error" ? "text-red-300" : "text-white/70"}`}
    >
      {status === "error" ? "Not saved" : "Saved"}
    </span>
  );
}

function BoardsList({
  boards,
  currentId,
  onDelete,
}: {
  boards: UnsysCanvasBoard[];
  currentId: string | null;
  onDelete: (board: UnsysCanvasBoard) => void;
}) {
  return (
    <div data-unsys-canvas-boards-menu-list className="flex flex-col gap-2">
      <p className={LABEL}>Saved boards</p>
      {boards.length ? (
        <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {boards.map((board) => (
            <li
              key={board.id}
              className={`flex items-stretch gap-1 border ${
                board.id === currentId ? "border-white/70" : "border-white/20"
              }`}
              data-unsys-canvas-saved-board={board.id}
            >
              <a
                href={unsysCanvasBoardHref(board.hash)}
                className="min-w-0 flex-1 truncate px-2 py-1.5 font-mono text-[12px] text-white hover:bg-neutral-900"
              >
                {board.title}
              </a>
              <button
                type="button"
                data-unsys-canvas-delete-board={board.id}
                aria-label={`Delete ${board.title}`}
                onClick={() => onDelete(board)}
                className="shrink-0 border-l border-white/20 px-2 font-mono text-[10px] uppercase tracking-wider text-white/70 hover:bg-neutral-900 hover:text-white"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="font-mono text-[11px] text-white/55">No saved boards on this device.</p>
      )}
      <a
        href={unsysCanvasDirectoryHref()}
        data-unsys-canvas-boards-link
        className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/80 hover:text-white"
      >
        All boards
      </a>
    </div>
  );
}

export function UnsysCanvasBoardMenu({ context, autosave }: UnsysCanvasBoardMenuProps) {
  const pop = usePopover();
  const [draft, setDraft] = useState("");
  const commitName = () => {
    if (draft.trim() && draft.trim() !== autosave.title) autosave.rename(draft);
  };
  const deleteBoard = (board: UnsysCanvasBoard) => {
    if (confirmDeleteUnsysCanvasBoard(board.title)) autosave.remove(board);
  };
  return (
    <div ref={pop.ref} data-unsys-canvas-board-menu className="relative flex items-center gap-2">
      <SavedHint status={autosave.status} />
      <button
        type="button"
        data-unsys-canvas-boards-menu
        aria-expanded={pop.open}
        aria-label="Board: rename, duplicate and switch"
        title={`${autosave.title}${autosave.status === "saved" ? " (saved)" : ""}. Rename, duplicate or switch boards`}
        onClick={() => {
          autosave.refresh();
          setDraft(autosave.title);
          pop.toggle();
        }}
        className={`${BTN} ${FRAME} min-w-0 max-w-[11rem] normal-case tracking-normal min-[1536px]:max-w-[14rem]`}
      >
        <CommandMark id="boards" className="h-3.5 w-3.5 shrink-0" />
        <span
          aria-hidden
          data-unsys-canvas-autosave-dot
          className={`h-1.5 w-1.5 shrink-0 rounded-full bg-white transition-opacity duration-500 ${
            autosave.status === "saved" ? "opacity-90" : "opacity-0"
          } ${autosave.status === "error" ? "!bg-red-300 !opacity-100" : ""}`}
        />
        {/* Below 1280 px the title is hidden so the chip stays clear of Excalidraw's toolbar. */}
        <span className="truncate font-sans text-[12px] font-medium max-[1279px]:hidden">
          {autosave.title}
        </span>
        <Caret open={pop.open} />
      </button>
      <CanvasInviteButton
        floating={false}
        disabled={!context.canInvite}
        hint={context.inviteHint}
        onClick={context.invite}
        className="h-8"
      />
      {pop.open ? (
        <div className={PANEL}>
          <label className={`block ${LABEL}`}>
            Board name
            <input
              data-unsys-canvas-board-name
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitName();
                  (event.target as HTMLInputElement).blur();
                }
              }}
              className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-sans text-[13px] normal-case tracking-normal text-white"
            />
          </label>
          <p className="font-mono text-[10px] leading-snug text-white/50">
            Saved on this device as you go.
          </p>
          <div className="flex flex-col">
            <button
              type="button"
              data-unsys-canvas-duplicate-board
              onClick={() => {
                commitName();
                void autosave.duplicate().then(() => pop.setOpen(false));
              }}
              className={ROW}
            >
              <span className="flex-1">Duplicate board</span>
            </button>
            <a href={unsysCanvasBlankBoardHref()} data-unsys-canvas-new-board className={ROW}>
              <span className="flex-1">New board</span>
            </a>
          </div>
          <div aria-hidden className="h-px w-full bg-white/20" />
          <BoardsList
            boards={autosave.boards}
            currentId={autosave.currentId}
            onDelete={deleteBoard}
          />
        </div>
      ) : null}
    </div>
  );
}
