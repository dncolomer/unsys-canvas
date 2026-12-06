import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");

describe("top-right host menu and rail toggle", () => {
  it("lets a host replace the built-in Invite with its own menu", () => {
    const canvas = read("src/components/ExcalidrawCanvas.tsx");
    expect(canvas).toContain("topRight?: (context: UnsysCanvasTopRightContext) => ReactNode;");
    expect(canvas).toContain("data-unsys-canvas-top-right");
    // Without topRight the built-in Invite still renders from `invite`.
    expect(canvas).toMatch(/\) : invite \? \(\s*<CanvasInviteButton/);
    const chrome = read("src/components/collaboration/canvas-collab-chrome.tsx");
    expect(chrome).toContain("floating = true");
  });

  it("puts minimize at the top of the rail as an icon, not a bottom text row", () => {
    const toggle = read("src/components/session-view/rail-toggle.tsx");
    expect(toggle).toContain("data-unsys-canvas-rail-toggle");
    expect(toggle).toContain("sticky top-0");
    const shell = read("src/UnsysCanvas.tsx");
    expect(shell).toContain("CanvasRailToggle");
    expect(shell).not.toContain("<span>Minimize</span>");
    // Hosts that pass no actions get no empty footer strip.
    expect(shell).toMatch(/slots\?\.actions \? \(/);
  });
});
