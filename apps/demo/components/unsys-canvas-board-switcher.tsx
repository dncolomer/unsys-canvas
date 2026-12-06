"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { readUnsysCanvasHashFromLocation } from "unsys-canvas";
import {
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHref,
  type UnsysCanvasBoard,
} from "@/lib/unsys-canvas-boards";
import { filterUnsysCanvasBoards } from "@/lib/unsys-canvas-saved-boards";
import { withUnsysCanvasLayoutQuery } from "@/lib/unsys-canvas-layout";

/** Rendered previews, kept for the page's lifetime. `null` means "could not draw it". */
const thumbCache = new Map<string, string | null>();

async function renderThumbnail(hash: string): Promise<string | null> {
  if (thumbCache.has(hash)) return thumbCache.get(hash) ?? null;
  try {
    const scene = await readUnsysCanvasHashFromLocation(hash);
    const live = (scene?.elements ?? []).filter((el) => !(el as { isDeleted?: boolean }).isDeleted);
    if (!scene || !live.length) {
      thumbCache.set(hash, null);
      return null;
    }
    const { exportScene } = await import("@excalidraw/excalidraw");
    const svg = await exportScene({
      type: "svg",
      data: {
        elements: live as never,
        appState: {} as never,
        files: (scene.files ?? null) as never,
      },
      config: {
        theme: "dark",
        canvasBackgroundColor: "#ffffff",
        padding: 16,
        maxWidthOrHeight: 420,
      },
    });
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const xml = new XMLSerializer().serializeToString(svg);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    thumbCache.set(hash, url);
    return url;
  } catch {
    thumbCache.set(hash, null);
    return null;
  }
}

function Thumb({ hash, title }: { hash: string; title: string }) {
  const [url, setUrl] = useState<string | null | undefined>(() =>
    thumbCache.has(hash) ? thumbCache.get(hash) : undefined,
  );
  useEffect(() => {
    let cancelled = false;
    void renderThumbnail(hash).then((next) => {
      if (!cancelled) setUrl(next);
    });
    return () => {
      cancelled = true;
    };
  }, [hash]);
  return (
    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-white/15 bg-[#0a0a0a]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Preview of ${title}`} className="h-full w-full object-contain" />
      ) : (
        <span className="font-mono text-[10px] uppercase tracking-wider text-white/30">
          {url === undefined ? "Drawing preview" : "Empty"}
        </span>
      )}
    </div>
  );
}

/**
 * Searchable thumbnail grid for jumping between saved boards.
 * Opens with Cmd/Ctrl+K or from the board chip. Type to filter, arrows to move,
 * Enter to open, Esc to close.
 */
export function UnsysCanvasBoardSwitcher({
  open,
  onClose,
  boards,
  currentId,
  onDelete,
  search,
}: {
  open: boolean;
  onClose: () => void;
  boards: UnsysCanvasBoard[];
  currentId: string | null;
  onDelete: (board: UnsysCanvasBoard) => void;
  search: string;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const filtered = useMemo(() => filterUnsysCanvasBoards(boards, query), [boards, query]);
  // Index 0 is the "New board" tile, so board tiles start at 1.
  const total = filtered.length + 1;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);
  useEffect(() => setIndex(0), [query]);

  if (!open) return null;

  const hrefFor = (i: number) =>
    i === 0
      ? withUnsysCanvasLayoutQuery(unsysCanvasBlankBoardHref(), search)
      : withUnsysCanvasLayoutQuery(unsysCanvasBoardHref(filtered[i - 1].hash), search);
  const go = (i: number) => {
    onClose();
    window.location.assign(hrefFor(i));
  };

  return (
    <div
      data-unsys-canvas-switcher
      role="dialog"
      aria-label="Switch board"
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 px-4 pt-[9vh] backdrop-blur-[2px]"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          setIndex((i) => Math.min(total - 1, i + 1));
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          setIndex((i) => Math.max(0, i - 1));
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          setIndex((i) => Math.min(total - 1, i + 3));
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          setIndex((i) => Math.max(0, i - 3));
        } else if (event.key === "Enter") {
          event.preventDefault();
          go(index);
        }
      }}
    >
      <div className="flex max-h-[78vh] w-full max-w-3xl flex-col gap-3 border border-white/35 bg-black p-4 shadow-[0_24px_64px_rgba(0,0,0,0.6)]">
        <input
          ref={inputRef}
          data-unsys-canvas-switcher-search
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search your boards"
          aria-label="Search your boards"
          className="w-full border border-white/30 bg-neutral-950 px-3 py-2 font-mono text-[13px] text-white placeholder:text-white/35"
        />
        <ul className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
          <li>
            <a
              href={hrefFor(0)}
              data-unsys-canvas-switcher-new
              onClick={onClose}
              className={`flex aspect-[4/3] h-full w-full flex-col items-center justify-center gap-1 border border-dashed font-mono text-[11px] uppercase tracking-[0.14em] text-white/80 hover:text-white ${
                index === 0 ? "border-white" : "border-white/30"
              }`}
            >
              <span className="text-xl leading-none">+</span>
              New board
            </a>
          </li>
          {filtered.map((board, i) => (
            <li
              key={board.id}
              data-unsys-canvas-switcher-board={board.id}
              className={`group relative flex flex-col border bg-black ${
                index === i + 1 ? "border-white" : "border-white/20"
              } ${board.id === currentId ? "ring-1 ring-white/50" : ""}`}
            >
              <a href={hrefFor(i + 1)} onClick={onClose} className="block hover:bg-neutral-950">
                <Thumb hash={board.hash} title={board.title} />
                <div className="flex items-baseline justify-between gap-2 px-2 py-1.5">
                  <span className="min-w-0 truncate font-sans text-[12px] font-medium text-white">
                    {board.title}
                  </span>
                  <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-white/40">
                    {board.id === currentId ? "Open" : board.added.slice(5, 10)}
                  </span>
                </div>
              </a>
              <button
                type="button"
                aria-label={`Delete ${board.title}`}
                data-unsys-canvas-delete-board={board.id}
                onClick={() => onDelete(board)}
                className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center border border-white/30 bg-black/80 font-mono text-[11px] leading-none text-white/70 hover:text-white group-hover:flex"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {!filtered.length && query ? (
          <p className="font-mono text-[11px] text-white/55">No board matches &quot;{query}&quot;.</p>
        ) : null}
        <p className="font-mono text-[10px] uppercase tracking-wider text-white/40">
          Type to search · arrows to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}
