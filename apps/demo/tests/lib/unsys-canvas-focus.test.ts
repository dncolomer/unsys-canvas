import { describe, expect, it } from "vitest";
import {
  FOCUS_EDGE_PX,
  FOCUS_IDLE_MS,
  initialUnsysCanvasFocusState as init,
  nextUnsysCanvasFocusState as next,
} from "@/lib/unsys-canvas-focus";

const move = (t: number, x: number, y: number) =>
  ({ type: "move", t, x, y, width: 1440, height: 900 }) as const;

describe("focus mode", () => {
  it("fades when drawing starts and stays faded while the pointer is down", () => {
    let s = next(init(), { type: "down", t: 100, inChrome: false });
    expect(s.focused).toBe(true);
    s = next(s, move(5000, 20, 10)); // even near an edge, a held pointer keeps focus
    expect(s.focused).toBe(true);
  });

  it("does not fade for presses in the sidebar or the menu", () => {
    const s = next(init(), { type: "down", t: 100, inChrome: true });
    expect(s.focused).toBe(false);
  });

  it("fades when typing on the board, but not when typing in a menu field", () => {
    expect(next(init(), { type: "key", t: 10, inChrome: false }).focused).toBe(true);
    expect(next(init(), { type: "key", t: 10, inChrome: true }).focused).toBe(false);
  });

  it("returns when the pointer nears an edge", () => {
    let s = next(init(), { type: "down", t: 0, inChrome: false });
    s = next(s, { type: "up", t: 50 });
    s = next(s, move(100, 700, 400));
    expect(s.focused).toBe(true);
    expect(next(s, move(120, FOCUS_EDGE_PX - 1, 400)).focused).toBe(false);
    expect(next(s, move(120, 700, 10)).focused).toBe(false);
    expect(next(s, move(120, 1440 - 10, 400)).focused).toBe(false);
  });

  it("returns when the pointer moves after a pause, not before", () => {
    let s = next(init(), { type: "key", t: 0, inChrome: false });
    s = next(s, move(10, 700, 400));
    expect(next(s, move(500, 760, 420)).focused).toBe(true);
    expect(next(s, move(FOCUS_IDLE_MS + 100, 760, 420)).focused).toBe(false);
    // a tiny jitter after the pause is not a move
    expect(next(s, move(FOCUS_IDLE_MS + 100, 702, 401)).focused).toBe(true);
  });
});
