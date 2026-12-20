export const CANVAS_HELP =
  "Write and draw on the board. Select marks or paint Marker, then run a command from the Commands box or the right-click menu. Auto-dictation starts when you click into board text. Marker (K) paints highlighter on an overlay to mark the words and regions a command should use.";

/** @deprecated Hosts should pass their own help copy via slots. */
export type SessionGuideId = "board";
export const SESSION_GUIDES = ["board"] as const;
export const SESSION_INSTRUCTIONS: Record<string, string> = {
  board: CANVAS_HELP,
};
