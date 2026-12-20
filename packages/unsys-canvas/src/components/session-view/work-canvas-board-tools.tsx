"use client";

import {
  WorkCanvasBookmarkButton,
  WorkCanvasBookmarkList,
} from "@/components/excalidraw-canvas/work-canvas-bookmark-button";
import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";

/**
 * Board section: bookmarks only. Map stays on search / the cheat sheet.
 * Latest is a Commands tile. Auto-dictation lives in Settings.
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

  if (collapsed) {
    return (
      <div
        data-unsys-canvas-board-tools
        className="mt-1 flex flex-col items-center gap-0.5 border-t border-white/20 px-1 pt-1"
      >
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
      </div>
    );
  }

  return (
    <div
      data-unsys-canvas-board-tools
      className="relative z-20 mt-1 flex min-h-0 shrink-0 flex-col gap-1.5 overflow-visible border-t border-white/15 px-1.5 py-2"
    >
      <div className="px-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">
        Board
      </div>
      <WorkCanvasBookmarkList
        bookmarks={board.bookmarks}
        canGoBack={board.canGoBack}
        onSaveNext={board.saveNextBookmark}
        onJump={board.jumpBookmark}
        onRename={board.renameBookmark}
        onDelete={board.deleteBookmark}
        onBack={board.backBookmark}
        disabled={disabled}
        saveLabel="Add bookmark"
      />
    </div>
  );
}
