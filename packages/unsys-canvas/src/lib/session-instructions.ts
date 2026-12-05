export const CANVAS_HELP =
  "Write and draw on the board. Select marks, then run a command. / or Space opens the command picker. Dictate places a Work note from speech. The pointer laser can Simplify, Concepts, Subdivide, Do/run, Refactor, or Pretty.";

/** @deprecated Hosts should pass their own help copy via slots. */
export type SessionGuideId = "board";
export const SESSION_GUIDES = ["board"] as const;
export const SESSION_INSTRUCTIONS: Record<string, string> = {
  board: CANVAS_HELP,
};
