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
  { id: "command", keys: "Alt+S / B / C / D / R / P (Option on a Mac)", action: "Run Simplify, Subdivide, Concepts, Do/run, Refactor or Pretty on the selection. Connect has no letter; use right-click or drag." },
  { id: "prompt-focus", keys: "/", action: "Focus the prompt box. Type / for slash commands (lenses, math, built-in commands)." },
  { id: "prompt-mic", keys: "Alt+M (Option on a Mac)", action: "Start or stop dictation in the prompt box." },
  { id: "palette", keys: "Cmd+K / Ctrl+K", action: "Open or close search: commands, board text, reply pieces, bookmarks, Ask about selection (focuses the prompt box)." },
  { id: "bookmark-save", keys: "Alt+Shift+1–9", action: "Save the current view in that bookmark slot." },
  { id: "bookmark-jump", keys: "Alt+1–9", action: "Jump to that bookmark." },
  { id: "bookmark-back", keys: "Alt+0", action: "Go back to where you were before the last jump." },
  { id: "bookmark-button", keys: "Bookmarks button", action: "Save to the next free slot, jump, rename, delete and go back without keys. Icon on the left of the prompt box." },
  { id: "map", keys: "Map button, or Toggle mini-map in search", action: "Show or hide the overview in the top-right, under the board name and Invite. There is no key for it." },
  { id: "focus-latest", keys: "Alt+G (Option on a Mac), or the dock button", action: "Show only the latest generated reply. Esc or the chip turns it off." },
  { id: "laser", keys: "K", action: "Laser pointer on or off. Draw a gesture with it to run a command." },
  { id: "connect-dwell", keys: "Drag a piece onto another, hold about half a second", action: "Connect the two: a short relation is placed between them with arrows." },
  { id: "connect-shift", keys: "Shift while dragging a piece onto another", action: "Connect at once, without the wait." },
  { id: "pick-piece", keys: "Double-click / Ctrl-click", action: "Pick one piece of a long reply." },
  { id: "copy-piece", keys: "Alt-drag", action: "Copy a picked piece out of its reply." },
  { id: "drag-text", keys: "Edit, highlight, drag", action: "Drag part of a text onto the board as its own text. The original stays." },
  { id: "right-click", keys: "Right-click", action: "Commands for the selection, and Pull out term on math pieces. Press and hold on touch." },
  { id: "capture-log", keys: "Cmd+Shift+D / Ctrl+Shift+D", action: "Show or hide the capture log." },
  { id: "escape", keys: "Esc", action: "Turn off latest-only view if it is on. Otherwise blur the prompt box, or close search, menus, the bookmark list, the capture log and this sheet. While editing text it ends the edit; otherwise it clears the tool or selection." },
  { id: "typing", keys: "Typing in a text box or field", action: "Our shortcuts stay out of the way while you type. Cmd/Ctrl+K still opens search. Cmd/Ctrl+Shift+D still toggles the capture log." },
  { id: "region", keys: "Alt+Shift+L (Option on a Mac)", action: "Region select: drag a box to lock a sticky scope. Switching tools keeps that region for prompts and lenses." },
  { id: "ghost-accept", keys: "Alt+Enter (Option on a Mac)", action: "Accept ghost proposals: dashed AI notes become ordinary board marks." },
  { id: "ghost-dismiss", keys: "Alt+Backspace (Option on a Mac)", action: "Dismiss ghost proposals on the board, or the selected ghost branch." },
  { id: "ghost-fork", keys: "Alt+Shift+F (Option on a Mac)", action: "Fork ghost branches: two or three brief continuations beside the region." },
  { id: "tethers", keys: "Alt+T (Option on a Mac)", action: "Toggle tethers: faint links to related marks. Nothing moves." },
  { id: "radar", keys: "Alt+E (Option on a Mac)", action: "Toggle tension radar: click a pin for a short probe as a ghost note." },
  { id: "inspect", keys: "Alt+I (Option on a Mac)", action: "Inspect or copy the Mermaid graph sent with the next prompt." },
  { id: "math", keys: "Alt+Q (Option on a Mac)", action: "Open Quick math in the Thinking rail. Place a result on the canvas with one click." },
] as const;

export const UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE =
  "Excalidraw's own shortcuts still apply. Plain number keys pick tools (1 select, 2 rectangle, 3 diamond, 4 ellipse, 5 arrow, 6 line, 7 draw, 8 text, 9 image, 0 eraser), Cmd/Ctrl+F finds text, Cmd/Ctrl+Z undoes and Cmd/Ctrl+Shift+Z redoes. Excalidraw's Help (?) has the full list.";
