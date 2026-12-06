"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CanvasInviteButton,
  CommandMark,
  unsysCanvasHasLiveElements,
  type UnsysCanvasScene,
  type UnsysCanvasTopRightContext,
} from "unsys-canvas";
import {
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHref,
  unsysCanvasDirectoryHref,
  type UnsysCanvasBoard,
} from "@/lib/unsys-canvas-boards";
import {
  confirmDeleteUnsysCanvasBoard,
  defaultUnsysCanvasBoardTitle,
  deleteSavedUnsysCanvasBoard,
  firstUnsysCanvasBoardText,
  hrefAfterDeletingOpenBoard,
  readSavedUnsysCanvasBoards,
  saveUnsysCanvasBoard,
  type SaveUnsysCanvasBoardReason,
} from "@/lib/unsys-canvas-saved-boards";
import type { UnsysCanvasAutosave } from "@/lib/use-unsys-canvas-autosave";
import {
  withUnsysCanvasLayoutQuery,
  type UnsysCanvasLayout,
} from "@/lib/unsys-canvas-layout";

/**
 * Floating top-right menu for the demo board: Invite, Boards and Save board.
 * These used to sit at the bottom of the left rail. The host picks one of four
 * layouts with `?layout=a|b|c|d` so they can be compared side by side.
 */

export type UnsysCanvasBoardMenuProps = {
  layout: UnsysCanvasLayout;
  scene: UnsysCanvasScene;
  flushHash: () => Promise<string>;
  context: UnsysCanvasTopRightContext;
  /** Autosave state, for the chip layouts (d, e). */
  autosave?: UnsysCanvasAutosave;
  /** Opens the Cmd/Ctrl+K board switcher (layout e). */
  onOpenSwitcher?: () => void;
};

const BTN =
  "flex h-8 shrink-0 items-center gap-1.5 px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90 hover:bg-neutral-900 hover:text-white disabled:cursor-not-allowed disabled:text-white/30";
const FRAME = "border border-white/45 bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]";
const PANEL =
  "absolute right-0 top-full z-50 mt-1.5 flex w-72 flex-col gap-2 border border-white/35 bg-black p-3 shadow-[0_12px_32px_rgba(0,0,0,0.5)]";
const LABEL = "font-mono text-[10px] uppercase tracking-wider text-white/60";
const ROW =
  "flex w-full items-center gap-2 px-2 py-1.5 text-left font-mono text-[11px] uppercase tracking-[0.12em] text-white/85 hover:bg-neutral-900 hover:text-white disabled:cursor-not-allowed disabled:text-white/30";

function statusCopy(reason: SaveUnsysCanvasBoardReason | "empty-board"): string {
  if (reason === "empty-board" || reason === "empty-hash") {
    return "Draw something before saving.";
  }
  if (reason === "invalid-hash" || reason === "quota") {
    return "This board could not be stored on this device.";
  }
  return "Saving is unavailable in this browser.";
}

function inviteTitle(context: UnsysCanvasTopRightContext): string {
  return context.canInvite
    ? "Copy a live board link"
    : context.inviteHint || "Invite needs a collaboration relay.";
}

/* ----------------------------- small pieces ----------------------------- */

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

function Dots() {
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="3.5" cy="8" r="1.3" />
      <circle cx="8" cy="8" r="1.3" />
      <circle cx="12.5" cy="8" r="1.3" />
    </svg>
  );
}

function Divider() {
  return <div aria-hidden className="h-px w-full bg-white/20" />;
}

/** Closes a popover on outside press and on Escape. */
function usePopover<T extends string>() {
  const [open, setOpen] = useState<T | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && event.target instanceof Node && !ref.current.contains(event.target)) {
        setOpen(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const toggle = useCallback((next: T) => setOpen((cur) => (cur === next ? null : next)), []);
  return { open, setOpen, toggle, ref };
}

function useSavedBoards() {
  const [boards, setBoards] = useState<UnsysCanvasBoard[]>([]);
  const refresh = useCallback(() => setBoards(readSavedUnsysCanvasBoards()), []);
  const remove = useCallback((board: UnsysCanvasBoard) => {
    if (!confirmDeleteUnsysCanvasBoard(board.title)) return;
    const result = deleteSavedUnsysCanvasBoard(board.id);
    if (!result.ok) return;
    setBoards(result.boards);
    const href = hrefAfterDeletingOpenBoard({
      deletedHash: result.deleted.hash,
      remaining: result.boards,
      currentHash: typeof window === "undefined" ? "" : window.location.hash,
    });
    if (href) window.location.assign(href);
  }, []);
  return { boards, refresh, remove };
}

function useSaveBoard(scene: UnsysCanvasScene, flushHash: () => Promise<string>) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canSave = unsysCanvasHasLiveElements(scene);

  const prepare = useCallback(() => {
    setSavedTitle(null);
    setError(canSave ? null : statusCopy("empty-board"));
    if (canSave) {
      setTitle((cur) =>
        cur.trim() ? cur : defaultUnsysCanvasBoardTitle({ text: firstUnsysCanvasBoardText(scene) }),
      );
    }
  }, [canSave, scene]);

  const submit = useCallback(async () => {
    if (busy) return false;
    if (!canSave) {
      setError(statusCopy("empty-board"));
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      const hash = await flushHash();
      const result = saveUnsysCanvasBoard({ title, hash });
      if (!result.ok) {
        setError(statusCopy(result.reason));
        return false;
      }
      setSavedTitle(result.board.title);
      return true;
    } finally {
      setBusy(false);
    }
  }, [busy, canSave, flushHash, title]);

  return { title, setTitle, busy, savedTitle, error, canSave, prepare, submit };
}

type SaveState = ReturnType<typeof useSaveBoard>;

function SaveForm({ save, heading }: { save: SaveState; heading?: string }) {
  return (
    <form
      data-unsys-canvas-save-form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save.submit();
      }}
    >
      <label className={`block ${LABEL}`}>
        {heading ?? "Board name"}
        <input
          data-unsys-canvas-save-title
          type="text"
          name="title"
          value={save.title}
          onChange={(event) => save.setTitle(event.target.value)}
          disabled={!save.canSave || save.busy}
          className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] normal-case tracking-normal text-white"
        />
      </label>
      {save.error ? (
        <p data-unsys-canvas-save-error className="font-mono text-[11px] text-red-300">
          {save.error}
        </p>
      ) : null}
      {save.savedTitle ? (
        <p data-unsys-canvas-save-done className="font-mono text-[11px] text-white">
          Saved &quot;{save.savedTitle}&quot;. It is in Boards.
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          data-unsys-canvas-save-confirm
          disabled={!save.canSave || save.busy}
          className="border border-white bg-white px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-black hover:bg-neutral-200 disabled:border-neutral-700 disabled:bg-neutral-900 disabled:text-neutral-500"
        >
          {save.busy ? "Saving" : "Save"}
        </button>
        <span className="font-mono text-[10px] leading-snug text-white/50">
          Keeps a copy on this device.
        </span>
      </div>
    </form>
  );
}

function BoardsList({
  boards,
  onDelete,
  search,
  currentTitle,
}: {
  boards: UnsysCanvasBoard[];
  onDelete: (board: UnsysCanvasBoard) => void;
  search: string;
  currentTitle?: string | null;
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
                currentTitle && board.title === currentTitle ? "border-white/70" : "border-white/20"
              }`}
              data-unsys-canvas-saved-board={board.id}
            >
              <a
                href={withUnsysCanvasLayoutQuery(unsysCanvasBoardHref(board.hash), search)}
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
        href={withUnsysCanvasLayoutQuery(unsysCanvasDirectoryHref(), search)}
        data-unsys-canvas-boards-link
        className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/80 hover:text-white"
      >
        All boards
      </a>
    </div>
  );
}

function InviteRow({ context }: { context: UnsysCanvasTopRightContext }) {
  return (
    <button
      type="button"
      data-unsys-canvas-invite
      aria-label="Invite"
      title={inviteTitle(context)}
      disabled={!context.canInvite}
      onClick={context.invite}
      className={ROW}
    >
      <span className="flex-1">Invite someone</span>
      <span className="text-[10px] normal-case tracking-normal text-white/50">Copies a link</span>
    </button>
  );
}

function InviteInline({ context }: { context: UnsysCanvasTopRightContext }) {
  return (
    <button
      type="button"
      data-unsys-canvas-invite
      aria-label="Invite"
      title={inviteTitle(context)}
      disabled={!context.canInvite}
      onClick={context.invite}
      className={`${BTN} font-semibold`}
    >
      Invite
    </button>
  );
}

function useSearch(): string {
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(window.location.search), []);
  return search;
}

/* ------------------------------ variant A ------------------------------- */
/** One bordered pill: Invite | Boards ▾ | Save icon. Boards and Save open a dropdown. */
function VariantA({ scene, flushHash, context }: UnsysCanvasBoardMenuProps) {
  const pop = usePopover<"boards" | "save">();
  const saved = useSavedBoards();
  const save = useSaveBoard(scene, flushHash);
  const search = useSearch();
  return (
    <div ref={pop.ref} data-unsys-canvas-layout="a" className="relative">
      <div className={`flex items-stretch divide-x divide-white/25 ${FRAME}`}>
        <InviteInline context={context} />
        <button
          type="button"
          data-unsys-canvas-boards-menu
          aria-expanded={pop.open === "boards"}
          aria-label="Boards"
          title="Boards"
          onClick={() => {
            saved.refresh();
            pop.toggle("boards");
          }}
          className={BTN}
        >
          <span>Boards</span>
          <Caret open={pop.open === "boards"} />
        </button>
        <button
          type="button"
          data-unsys-canvas-save-board
          aria-expanded={pop.open === "save"}
          aria-label="Save board"
          title={save.canSave ? "Save board" : "Draw something before saving"}
          onClick={() => {
            save.prepare();
            pop.toggle("save");
          }}
          className={`${BTN} px-2`}
        >
          <CommandMark id="save" className="h-4 w-4" />
        </button>
      </div>
      {pop.open === "boards" ? (
        <div className={PANEL}>
          <BoardsList boards={saved.boards} onDelete={saved.remove} search={search} />
        </div>
      ) : null}
      {pop.open === "save" ? (
        <div className={PANEL}>
          <SaveForm save={save} />
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------ variant B ------------------------------- */
/** A single menu button. Everything (Invite, Save, Boards) lives in one popover. */
function VariantB({ scene, flushHash, context }: UnsysCanvasBoardMenuProps) {
  const pop = usePopover<"menu">();
  const saved = useSavedBoards();
  const save = useSaveBoard(scene, flushHash);
  const search = useSearch();
  return (
    <div ref={pop.ref} data-unsys-canvas-layout="b" className="relative">
      <button
        type="button"
        data-unsys-canvas-boards-menu
        data-unsys-canvas-save-board
        aria-expanded={pop.open === "menu"}
        aria-label="Board menu"
        title="Board menu"
        onClick={() => {
          saved.refresh();
          save.prepare();
          pop.toggle("menu");
        }}
        className={`${BTN} ${FRAME} h-8 w-8 justify-center px-0`}
      >
        <Dots />
      </button>
      {pop.open === "menu" ? (
        <div className={`${PANEL} w-80 gap-3`}>
          <InviteRow context={context} />
          <Divider />
          <SaveForm save={save} heading="Save this board" />
          <Divider />
          <BoardsList boards={saved.boards} onDelete={saved.remove} search={search} />
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------ variant C ------------------------------- */
/** Invite is the one visible action; its caret opens a short action list. */
function VariantC({ scene, flushHash, context }: UnsysCanvasBoardMenuProps) {
  const pop = usePopover<"menu">();
  const saved = useSavedBoards();
  const save = useSaveBoard(scene, flushHash);
  const search = useSearch();
  const [section, setSection] = useState<"save" | "boards" | null>(null);
  return (
    <div ref={pop.ref} data-unsys-canvas-layout="c" className="relative">
      <div className="flex items-stretch border border-white bg-white text-black shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          data-unsys-canvas-invite
          aria-label="Invite"
          title={inviteTitle(context)}
          disabled={!context.canInvite}
          onClick={context.invite}
          className="h-8 px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-neutral-200 disabled:cursor-not-allowed disabled:text-neutral-500"
        >
          Invite
        </button>
        <button
          type="button"
          data-unsys-canvas-boards-menu
          data-unsys-canvas-save-board
          aria-expanded={pop.open === "menu"}
          aria-label="More board actions"
          title="Boards and Save"
          onClick={() => {
            saved.refresh();
            setSection(null);
            pop.toggle("menu");
          }}
          className="flex h-8 w-8 items-center justify-center border-l border-black/30 hover:bg-neutral-200"
        >
          <Caret open={pop.open === "menu"} />
        </button>
      </div>
      {pop.open === "menu" ? (
        <div className={`${PANEL} w-72 gap-1 p-1.5`}>
          <MenuItem
            icon={<CommandMark id="save" className="h-3.5 w-3.5" />}
            label="Save board"
            active={section === "save"}
            onClick={() => {
              save.prepare();
              setSection((cur) => (cur === "save" ? null : "save"));
            }}
          />
          {section === "save" ? (
            <div className="border-t border-white/15 p-2">
              <SaveForm save={save} />
            </div>
          ) : null}
          <MenuItem
            icon={<CommandMark id="boards" className="h-3.5 w-3.5" />}
            label="Boards"
            active={section === "boards"}
            onClick={() => setSection((cur) => (cur === "boards" ? null : "boards"))}
          />
          {section === "boards" ? (
            <div className="border-t border-white/15 p-2">
              <BoardsList boards={saved.boards} onDelete={saved.remove} search={search} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={active}
      onClick={onClick}
      className={`${ROW} ${active ? "bg-neutral-900 text-white" : ""}`}
    >
      {icon}
      <span className="flex-1">{label}</span>
      <Caret open={active} />
    </button>
  );
}

/* --------------------------- variants D and E --------------------------- */
/**
 * A board title chip next to Invite. There is no Save button: the open board is
 * saved on this device after a pause, and a quiet "Saved" hint says so. The chip's
 * dropdown renames, duplicates, starts a new board and switches boards.
 * D lists every saved board in the dropdown. E keeps only the latest few and opens
 * the Cmd/Ctrl+K thumbnail switcher for the rest (and fades the chrome while drawing).
 */
function SavedHint({ status }: { status: UnsysCanvasAutosave["status"] }) {
  const text = status === "saved" ? "Saved" : status === "error" ? "Not saved" : "";
  return (
    <span
      data-unsys-canvas-autosave-status={status}
      aria-live="polite"
      className={`pointer-events-none whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.14em] transition-opacity duration-500 ${
        status === "saved" || status === "error" ? "opacity-80" : "opacity-0"
      } ${status === "error" ? "text-red-300" : "text-white/70"}`}
    >
      {text || "Saved"}
    </span>
  );
}

function VariantChip({
  context,
  autosave,
  onOpenSwitcher,
  compact,
}: UnsysCanvasBoardMenuProps & { compact: boolean }) {
  const pop = usePopover<"board">();
  const search = useSearch();
  const [draft, setDraft] = useState("");
  const layout = compact ? "e" : "d";
  if (!autosave) return null;
  const others = autosave.boards.filter((board) => board.id !== autosave.currentId);
  const commitName = () => {
    if (draft.trim() && draft.trim() !== autosave.title) autosave.rename(draft);
  };
  const deleteBoard = (board: UnsysCanvasBoard) => {
    if (confirmDeleteUnsysCanvasBoard(board.title)) autosave.remove(board);
  };
  return (
    <div
      ref={pop.ref}
      data-unsys-canvas-layout={layout}
      className="relative flex items-center gap-2"
    >
      <SavedHint status={autosave.status} />
      <button
        type="button"
        data-unsys-canvas-boards-menu
        aria-expanded={pop.open === "board"}
        aria-label="Board: rename, duplicate and switch"
        title="Rename, duplicate or switch boards"
        onClick={() => {
          autosave.refresh();
          setDraft(autosave.title);
          pop.toggle("board");
        }}
        className={`${BTN} ${FRAME} max-w-[14rem] normal-case tracking-normal`}
      >
        <CommandMark id="boards" className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate font-sans text-[12px] font-medium">{autosave.title}</span>
        <Caret open={pop.open === "board"} />
      </button>
      <CanvasInviteButton
        floating={false}
        disabled={!context.canInvite}
        hint={context.inviteHint}
        onClick={context.invite}
        className="h-8"
      />
      {pop.open === "board" ? (
        <div className={`${PANEL} w-80 gap-3`}>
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
                void autosave.duplicate().then(() => pop.setOpen(null));
              }}
              className={ROW}
            >
              <span className="flex-1">Duplicate board</span>
            </button>
            <a
              href={withUnsysCanvasLayoutQuery(unsysCanvasBlankBoardHref(), search)}
              data-unsys-canvas-new-board
              className={ROW}
            >
              <span className="flex-1">New board</span>
            </a>
          </div>
          <Divider />
          {compact ? (
            <div className="flex flex-col gap-2" data-unsys-canvas-boards-menu-list>
              <p className={LABEL}>Recent</p>
              {others.length ? (
                <ul className="flex flex-col gap-1">
                  {others.slice(0, 4).map((board) => (
                    <li key={board.id} className="border border-white/20" data-unsys-canvas-saved-board={board.id}>
                      <a
                        href={withUnsysCanvasLayoutQuery(unsysCanvasBoardHref(board.hash), search)}
                        className="block truncate px-2 py-1.5 font-mono text-[12px] text-white hover:bg-neutral-900"
                      >
                        {board.title}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-[11px] text-white/55">No other boards yet.</p>
              )}
              <button
                type="button"
                data-unsys-canvas-open-switcher
                onClick={() => {
                  pop.setOpen(null);
                  onOpenSwitcher?.();
                }}
                className="flex items-center justify-between border border-white/40 px-2 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-white/90 hover:border-white hover:text-white"
              >
                <span>Browse all boards</span>
                <kbd className="border border-white/30 px-1 text-[10px] normal-case text-white/60">
                  Ctrl K
                </kbd>
              </button>
            </div>
          ) : (
            <BoardsList
              boards={autosave.boards}
              onDelete={deleteBoard}
              search={search}
              currentTitle={autosave.current?.title ?? null}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

export function UnsysCanvasBoardMenu(props: UnsysCanvasBoardMenuProps) {
  switch (props.layout) {
    case "b":
      return <VariantB {...props} />;
    case "c":
      return <VariantC {...props} />;
    case "d":
      return <VariantChip {...props} compact={false} />;
    case "e":
      return <VariantChip {...props} compact />;
    default:
      return <VariantA {...props} />;
  }
}
