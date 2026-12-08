"use client";

import { CommandMark } from "@/components/excalidraw-canvas/command-plate";
import {
  UNSYS_CANVAS_CHEATSHEET_LABEL,
  UNSYS_CANVAS_CONTEXT_MENU_ROW_HINT,
  UNSYS_CANVAS_CONTEXT_MENU_ROW_LABEL,
  UNSYS_CANVAS_CONTEXT_MENU_ROW_TOOLTIP,
  UNSYS_CANVAS_SHORTCUT_MOD_HINT,
  unsysCanvasCommandShortcutAltLabel,
  unsysCanvasCommandShortcutAppleLabel,
  unsysCanvasCommandsFor,
  type UnsysCanvasCommandId,
} from "@/lib/work-canvas/work-canvas-commands";
import { UNSYS_CANVAS_FRAGMENT_HINTS } from "@/lib/work-canvas/work-canvas-fragments";
import {
  UNSYS_CANVAS_LASER_GESTURES,
  UNSYS_CANVAS_POINTER_LABEL,
  UNSYS_CANVAS_POINTER_SHORTCUT,
  UNSYS_CANVAS_POINTER_TOOLTIP,
} from "@/lib/work-canvas/work-canvas-laser-gestures";
import {
  UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE,
  UNSYS_CANVAS_SHORTCUT_TABLE,
} from "@/lib/work-canvas/work-canvas-shortcuts";
import { useEffect } from "react";
import { useExtraCommands } from "@/components/extra-commands-context";
import type { SessionGuideId } from "@/lib/session-instructions";

export function CanvasCommandCheatsheet({
  guide,
  open,
  onClose,
}: {
  guide?: string;
  open: boolean;
  onClose: () => void;
}) {
  const extras = useExtraCommands();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  const commands = unsysCanvasCommandsFor(guide, extras);
  return (
    <div
      data-unsys-canvas-command-cheatsheet
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={UNSYS_CANVAS_CHEATSHEET_LABEL}
        className="max-h-[min(42rem,calc(100vh-2rem))] w-full max-w-xl overflow-y-auto border border-white bg-black p-5 text-white"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-mono text-[12px] font-semibold uppercase tracking-[0.16em]">
            {UNSYS_CANVAS_CHEATSHEET_LABEL}
          </h2>
          <button
            type="button"
            data-unsys-canvas-command-cheatsheet-close
            onClick={onClose}
            className="border border-white/40 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white/80 hover:border-white hover:text-white"
          >
            Close
          </button>
        </div>
        <p
          data-unsys-canvas-command-cheatsheet-mac
          className="mb-3 font-mono text-[11px] leading-snug text-white/70"
        >
          {UNSYS_CANVAS_SHORTCUT_MOD_HINT}
        </p>
        <ul className="flex flex-col gap-2">
          {commands.map((command) => (
            <li
              key={command.id}
              data-unsys-canvas-command-cheatsheet-row={command.id}
              className="flex items-start gap-2 border border-white/20 px-2 py-2"
            >
              <CommandMark
                id={command.id as UnsysCanvasCommandId}
                label={command.label}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold">{command.label}</span>
                  <span className="flex shrink-0 items-baseline gap-1.5 font-mono text-[10px] text-white/55">
                    <kbd data-shortcut-apple={command.shortcut}>
                      {unsysCanvasCommandShortcutAppleLabel(command.shortcut)}
                    </kbd>
                    <kbd data-shortcut-alt={command.shortcut} className="text-white/40">
                      {unsysCanvasCommandShortcutAltLabel(command.shortcut)}
                    </kbd>
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">{command.tooltip}</p>
                {command.gestureHint ? (
                  <p className="mt-1 font-mono text-[10px] leading-snug text-white/50">{command.gestureHint}</p>
                ) : null}
              </div>
            </li>
          ))}
          <li
            data-unsys-canvas-command-cheatsheet-row="context-menu"
            className="flex items-start gap-2 border border-white/20 px-2 py-2"
          >
            <CommandMark id="picker" label={UNSYS_CANVAS_CONTEXT_MENU_ROW_LABEL} className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold">{UNSYS_CANVAS_CONTEXT_MENU_ROW_LABEL}</span>
                <span className="flex shrink-0 items-baseline gap-1.5 font-mono text-[10px] text-white/55">
                  <kbd>{UNSYS_CANVAS_CONTEXT_MENU_ROW_HINT}</kbd>
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">
                {UNSYS_CANVAS_CONTEXT_MENU_ROW_TOOLTIP}
              </p>
            </div>
          </li>
          <li
            data-unsys-canvas-command-cheatsheet-row="pointer"
            className="flex items-start gap-2 border border-white/20 px-2 py-2"
          >
            <CommandMark id="pointer" label={UNSYS_CANVAS_POINTER_LABEL} className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold">{UNSYS_CANVAS_POINTER_LABEL}</span>
                <span className="flex shrink-0 items-baseline gap-1.5 font-mono text-[10px] text-white/55">
                  <kbd data-shortcut-apple={UNSYS_CANVAS_POINTER_SHORTCUT}>
                    {UNSYS_CANVAS_POINTER_SHORTCUT.toUpperCase()}
                  </kbd>
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">
                Toggle. {UNSYS_CANVAS_POINTER_TOOLTIP}
              </p>
            </div>
          </li>
        </ul>
        <h3 className="mb-2 mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
          Pointer gestures
        </h3>
        <ul className="flex flex-col gap-2">
          {UNSYS_CANVAS_LASER_GESTURES.map((row) => (
            <li
              key={row.command}
              data-unsys-canvas-command-cheatsheet-gesture={row.command}
              className="flex items-start gap-2 border border-white/20 px-2 py-2"
            >
              <CommandMark
                id={row.command as UnsysCanvasCommandId}
                label={row.label}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold">{row.label}</span>
                  <span className="shrink-0 font-mono text-[10px] text-white/55">{row.gesture}</span>
                </div>
                <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">{row.hint}</p>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mb-2 mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
          Pieces
        </h3>
        <ul className="flex flex-col gap-2">
          {UNSYS_CANVAS_FRAGMENT_HINTS.map((row) => (
            <li
              key={row.id}
              data-unsys-canvas-command-cheatsheet-fragment={row.id}
              className="flex items-start gap-2 border border-white/20 px-2 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold">{row.label}</span>
                  <span className="shrink-0 font-mono text-[10px] text-white/55">
                    <kbd>{row.keys}</kbd>
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">{row.hint}</p>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mb-2 mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
          Search, map, bookmarks
        </h3>
        <ul className="flex flex-col gap-2">
          <li
            data-unsys-canvas-command-cheatsheet-row="search"
            className="flex items-start gap-2 border border-white/20 px-2 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold">Search everything</span>
                <span className="shrink-0 font-mono text-[10px] text-white/55">
                  <kbd>⌘K / Ctrl+K</kbd>
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">
                Opens Excalidraw&apos;s command palette with this board&apos;s commands, text and reply pieces, bookmarks, and Ask about selection (focuses the prompt box). Canvas text search remains Cmd/Ctrl+F.
              </p>
            </div>
          </li>
          <li
            data-unsys-canvas-command-cheatsheet-row="minimap"
            className="flex items-start gap-2 border border-white/20 px-2 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold">Mini-map</span>
                <span className="shrink-0 font-mono text-[10px] text-white/55">
                  <kbd>Map</kbd>
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">
                Excalidraw&apos;s overview, opened from the Map icon on the left of the prompt box. It appears in the top-right, under the board name and Invite. Click or drag it to pan.
              </p>
            </div>
          </li>
          <li
            data-unsys-canvas-command-cheatsheet-row="bookmarks"
            className="flex items-start gap-2 border border-white/20 px-2 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold">Bookmarks</span>
                <span className="shrink-0 font-mono text-[10px] text-white/55">
                  <kbd>⌥⇧1–9 / ⌥1–9 / ⌥0</kbd>
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-snug text-white/70">
                Alt+Shift+1–9 saves this view (scroll, zoom, and a selected mark if there is one). Alt+1–9 jumps there. Alt+0 returns to where you were before the last jump. Plain number keys keep switching tools. Or use the Bookmarks icon on the left of the prompt box: save to the next free slot, jump, rename, delete and go back. The list opens above the box. They save with the board.
              </p>
            </div>
          </li>
        </ul>
        <h3 className="mb-2 mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
          All shortcuts
        </h3>
        <table data-unsys-canvas-command-cheatsheet-shortcuts className="w-full border-collapse font-mono text-[11px]">
          <tbody>
            {UNSYS_CANVAS_SHORTCUT_TABLE.map((row) => (
              <tr
                key={row.id}
                data-unsys-canvas-command-cheatsheet-shortcut={row.id}
                className="border border-white/20 align-top"
              >
                <th scope="row" className="w-2/5 px-2 py-1.5 text-left font-semibold text-white">
                  <kbd>{row.keys}</kbd>
                </th>
                <td className="px-2 py-1.5 leading-snug text-white/70">{row.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p
          data-unsys-canvas-command-cheatsheet-excalidraw
          className="mt-3 font-mono text-[11px] leading-snug text-white/60"
        >
          {UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE}
        </p>
      </div>
    </div>
  );
}
