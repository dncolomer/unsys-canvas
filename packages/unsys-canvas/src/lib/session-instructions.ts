export const CANVAS_HELP =
  "Write and draw on the board. Select marks, then run a command from the right-click menu. Ask from the prompt box at the bottom; the microphone lives in that box. Auto-dictation starts when you click into text. Marker (K) paints highlighter on an overlay to mark the words and regions a command should use.";

/** @deprecated Hosts should pass their own help copy via slots. */
export type SessionGuideId = "board";
export const SESSION_GUIDES = ["board"] as const;
export const SESSION_INSTRUCTIONS: Record<string, string> = {
  board: CANVAS_HELP,
};
