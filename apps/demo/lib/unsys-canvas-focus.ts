/**
 * Focus mode: while the learner draws or types, the sidebar and the floating menu
 * fade out. They come back when the pointer nears an edge, or moves after a pause.
 * This file is the pure state machine; `useUnsysCanvasFocusMode` wires it to the DOM.
 */
export const FOCUS_EDGE_PX = 56;
export const FOCUS_IDLE_MS = 1200;
export const FOCUS_MOVE_PX = 6;

export type UnsysCanvasFocusState = {
  focused: boolean;
  /** Pointer is held down on the board. */
  down: boolean;
  lastActivity: number;
  lastX: number;
  lastY: number;
};

export type UnsysCanvasFocusEvent =
  | { type: "down"; t: number; inChrome: boolean }
  | { type: "up"; t: number }
  | { type: "key"; t: number; inChrome: boolean }
  | { type: "move"; t: number; x: number; y: number; width: number; height: number }
  | { type: "reveal" };

export function initialUnsysCanvasFocusState(): UnsysCanvasFocusState {
  return { focused: false, down: false, lastActivity: 0, lastX: 0, lastY: 0 };
}

export function nextUnsysCanvasFocusState(
  state: UnsysCanvasFocusState,
  event: UnsysCanvasFocusEvent,
): UnsysCanvasFocusState {
  switch (event.type) {
    case "reveal":
      return { ...state, focused: false, down: false };
    case "down":
      // Pressing inside the sidebar or the menu is never "drawing".
      if (event.inChrome) return { ...state, focused: false, down: false, lastActivity: event.t };
      return { ...state, focused: true, down: true, lastActivity: event.t };
    case "up":
      return { ...state, down: false, lastActivity: event.t };
    case "key":
      if (event.inChrome) return state;
      return { ...state, focused: true, lastActivity: event.t };
    case "move": {
      const moved = Math.hypot(event.x - state.lastX, event.y - state.lastY);
      const next = { ...state, lastX: event.x, lastY: event.y };
      if (state.down || !state.focused) return next;
      const nearEdge =
        event.x < FOCUS_EDGE_PX ||
        event.x > event.width - FOCUS_EDGE_PX ||
        event.y < FOCUS_EDGE_PX;
      const afterPause = event.t - state.lastActivity > FOCUS_IDLE_MS && moved > FOCUS_MOVE_PX;
      if (nearEdge || afterPause) return { ...next, focused: false };
      return next;
    }
  }
}
