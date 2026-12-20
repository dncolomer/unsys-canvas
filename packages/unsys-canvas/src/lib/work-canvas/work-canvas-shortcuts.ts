/**
 * Every keyboard shortcut and gesture the package handles itself, in one list.
 * The cheat sheet renders this table and the README repeats it (a test keeps them in step).
 * Excalidraw's own shortcuts are not duplicated here; the note below points to them.
 */
export type UnsysCanvasShortcutRow = {
  id: string;
  keys: string;
  action: string;
};

export const UNSYS_CANVAS_SHORTCUT_TABLE: readonly UnsysCanvasShortcutRow[] = [
  { id: "command", keys: "Alt+S / B / C / D / R / Q (Option on a Mac)", action: "Apply Simplify, Subdivide, Concepts, Run, Refactor or Questions on the selection (Questions also works on the whole board)." },
  { id: "prompt-mic", keys: "Alt+M (Option on a Mac)", action: "Turn auto-dictation on or off. When on, focusing a board text starts dictation while you type." },
  { id: "auto-dictation", keys: "Auto-dictation checkbox", action: "When on (default), focusing a board text starts dictation while you type. Stored on this device. Lives in the Commands sidebar." },
  { id: "marker", keys: "K", action: "Marker: paint highlighter on an overlay to mark context. Commands box or K. Pan and zoom while it is on. Esc stops painting. Clear marker next to Marker in the Commands box removes the marks." },
  { id: "palette", keys: "Cmd+K / Ctrl+K", action: "Open or close search: commands, board text, reply pieces, bookmarks, Ask about selection." },
  { id: "bookmark-save", keys: "Alt+Shift+1–9", action: "Save the current view in that bookmark slot." },
  { id: "bookmark-jump", keys: "Alt+1–9", action: "Jump to that bookmark." },
  { id: "bookmark-back", keys: "Alt+0", action: "Go back to where you were before the last jump." },
  { id: "bookmark-button", keys: "Bookmarks button", action: "Save to the next free slot, jump, rename, delete and go back without keys. Lives in the Commands sidebar." },
  { id: "map", keys: "Map button, or Toggle mini-map in search", action: "Show or hide the overview in the top-right, under the board name and Invite. Map lives in the Commands sidebar. There is no key for it." },
  { id: "focus-latest", keys: "Alt+G (Option on a Mac), or the Commands sidebar", action: "Show only the latest generated reply. Esc or the chip turns it off." },
  { id: "pick-piece", keys: "Double-click / Ctrl-click", action: "Pick one piece of a long reply." },
  { id: "copy-piece", keys: "Alt-drag", action: "Copy a picked piece out of its reply." },
  { id: "drag-text", keys: "Edit, highlight, drag", action: "Drag part of a text onto the board as its own text. The original stays." },
  { id: "right-click", keys: "Right-click", action: "Commands for the selection, and Pull out term on math pieces. Press and hold on touch." },
  { id: "capture-log", keys: "Cmd+Shift+D / Ctrl+Shift+D", action: "Show or hide the capture log." },
  { id: "escape", keys: "Esc", action: "Turn off latest-only view if it is on. Otherwise close search, menus, the bookmark list, the capture log and this sheet. While editing text it ends the edit; otherwise it clears the tool or selection." },
  { id: "typing", keys: "Typing in a text box or field", action: "Our shortcuts stay out of the way while you type. Cmd/Ctrl+K still opens search. Cmd/Ctrl+Shift+D still toggles the capture log." },
] as const;

export const UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE =
  "Excalidraw's own shortcuts still apply. Plain number keys pick tools (1 select, 2 rectangle, 3 diamond, 4 ellipse, 5 arrow, 6 line, 7 draw, 8 text, 9 image, 0 eraser), Cmd/Ctrl+F finds text, Cmd/Ctrl+Z undoes and Cmd/Ctrl+Shift+Z redoes. Excalidraw's Help (?) has the full list.";
