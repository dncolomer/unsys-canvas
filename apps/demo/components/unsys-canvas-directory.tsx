"use client";

import { useEffect, useState } from "react";
import {
  UNSYS_CANVAS_BOARDS,
  unsysCanvasBlankBoardHref,
  unsysCanvasBoardHref,
  unsysCanvasBoardHash,
  type UnsysCanvasBoard,
} from "@/lib/unsys-canvas-boards";
import {
  confirmDeleteUnsysCanvasBoard,
  deleteSavedUnsysCanvasBoard,
  hrefAfterDeletingOpenBoard,
  listUnsysCanvasDirectoryBoards,
} from "@/lib/unsys-canvas-saved-boards";
import { UNSYS_CANVAS_HASH_PREFIX } from "unsys-canvas/core";

export function UnsysCanvasDirectory() {
  const [boards, setBoards] = useState<readonly UnsysCanvasBoard[]>(UNSYS_CANVAS_BOARDS);

  useEffect(() => {
    const fragment = unsysCanvasBoardHash(window.location.hash || "");
    if (!fragment.startsWith(UNSYS_CANVAS_HASH_PREFIX)) return;
    window.location.replace(`${unsysCanvasBlankBoardHref()}#${fragment}`);
  }, []);

  useEffect(() => {
    setBoards(listUnsysCanvasDirectoryBoards(UNSYS_CANVAS_BOARDS));
  }, []);

  const deleteBoard = (board: UnsysCanvasBoard) => {
    if (!confirmDeleteUnsysCanvasBoard(board.title)) return;
    const result = deleteSavedUnsysCanvasBoard(board.id, undefined, UNSYS_CANVAS_BOARDS);
    if (!result.ok) return;
    setBoards(listUnsysCanvasDirectoryBoards(UNSYS_CANVAS_BOARDS));
    const href = hrefAfterDeletingOpenBoard({
      deletedHash: result.deleted.hash,
      remaining: result.boards,
      currentHash: typeof window === "undefined" ? "" : window.location.hash,
    });
    if (href) window.location.assign(href);
  };

  return (
    <main
      data-unsys-canvas-directory
      className="min-h-screen bg-black px-6 py-12 text-white md:px-10"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
        <header className="flex flex-col gap-3 border-b border-white/20 pb-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/55">
            Unsys Canvas
          </p>
          <h1 className="font-mono text-3xl font-semibold tracking-tight">Boards</h1>
          <p className="max-w-2xl font-mono text-[13px] leading-relaxed text-white/70">
            Open a saved board to continue from that snapshot. The live canvas stays in
            the URL hash, so you can bookmark a tab or copy the address bar to share.
            The board you are working on is saved to this list on this device as you go. API keys
            stay in the browser and never go into these links.
          </p>
          <a
            href={unsysCanvasBlankBoardHref()}
            data-unsys-canvas-blank-board
            className="mt-2 inline-flex w-fit items-center border border-white bg-white px-3 py-2 font-mono text-[12px] uppercase tracking-[0.14em] text-neutral-950 hover:bg-neutral-200"
          >
            Blank board
          </a>
        </header>
        <ul className="flex flex-col gap-3">
          {boards.map((board) => (
            <li key={board.id} className="flex items-stretch gap-0 border border-white/25 bg-neutral-950">
              <a
                href={unsysCanvasBoardHref(board.hash)}
                data-unsys-canvas-board-link={board.id}
                data-unsys-canvas-board-origin={board.origin ?? "catalog"}
                className="flex min-w-0 flex-1 flex-col gap-2 px-4 py-4 hover:border-white hover:bg-neutral-900"
              >
                <span className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-[15px] font-semibold uppercase tracking-[0.12em]">
                    {board.title}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-white/50">{board.added}</span>
                </span>
                {board.note ? (
                  <span className="font-mono text-[12px] leading-relaxed text-white/65">
                    {board.note}
                  </span>
                ) : null}
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
                  {board.origin === "local" ? "Open saved board" : "Open board"}
                </span>
              </a>
              <button
                type="button"
                data-unsys-canvas-delete-board={board.id}
                aria-label={`Delete ${board.title}`}
                onClick={() => deleteBoard(board)}
                className="shrink-0 border-l border-white/25 px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/70 hover:bg-neutral-900 hover:text-white"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        <p className="font-mono text-[11px] leading-relaxed text-white/45">
          The board you are working on is saved to this list on this device as you go. Sharing is
          still the board URL. Catalog boards ship with the app in{" "}
          <code className="text-white/70">lib/unsys-canvas-boards.ts</code>. Delete removes a
          saved snapshot, or hides a catalog board on this device.
        </p>
      </div>
    </main>
  );
}
