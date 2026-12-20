import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FALLBACK_AESTHETIC_IMAGES,
  SYSTEM_AESTHETIC_IMAGES,
  aestheticImageForId,
  nextAestheticImage,
} from "@/lib/aesthetics";
import { readRepo } from "../helpers/surface-source";

const ROOT = join(__dirname, "../..");

describe("ported aesthetic stills", () => {
  it("ships every listed still under public/", () => {
    expect(SYSTEM_AESTHETIC_IMAGES.length).toBeGreaterThan(20);
    expect(FALLBACK_AESTHETIC_IMAGES.every((url) => SYSTEM_AESTHETIC_IMAGES.includes(url))).toBe(
      true,
    );
    for (const url of SYSTEM_AESTHETIC_IMAGES) {
      expect(url.startsWith("/aesthetics/")).toBe(true);
      expect(existsSync(join(ROOT, "public", url.slice(1)))).toBe(true);
    }
  });

  it("picks a stable still and cycles through the full set", () => {
    const first = aestheticImageForId("unsys-canvas");
    const again = aestheticImageForId("unsys-canvas");
    expect(first).toBe(again);
    expect(SYSTEM_AESTHETIC_IMAGES).toContain(first);
    const stepped = new Set<string>();
    let current = first;
    for (let i = 0; i < SYSTEM_AESTHETIC_IMAGES.length; i += 1) {
      current = nextAestheticImage(current);
      stepped.add(current);
    }
    expect(stepped.size).toBe(SYSTEM_AESTHETIC_IMAGES.length);
  });

  it("puts the still in the rail and keeps command tiles compact", () => {
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("CanvasTopicCard");
    expect(app).toContain("onDictateActive={speech.onDictateActive}");
    expect(app).toContain("getLiveTranscript={speech.getLiveTranscript}");
    expect(app).toContain("CanvasRailToggle");
    expect(app).toContain("data-unsys-canvas-rail-collapsed");
    // Boards and Save board left the rail: they live in the floating top-right menu.
    expect(app).toContain("UnsysCanvasBoardMenu");
    expect(app).toContain("topRight=");
    expect(app).not.toContain("data-unsys-canvas-rail-actions");
    expect(app).not.toContain("<UnsysCanvasBoardsMenu");
    expect(app).not.toContain("<UnsysCanvasSaveBoard");
    const settingsAt = app.indexOf("<UnsysCanvasSettings");
    const toggleAt = app.indexOf("<CanvasRailToggle");
    expect(settingsAt).toBeGreaterThan(-1);
    // Minimize is the first control in the rail, above the topic card and Settings.
    expect(toggleAt).toBeGreaterThan(-1);
    expect(toggleAt).toBeLessThan(app.indexOf("<CanvasTopicCard"));
    expect(toggleAt).toBeLessThan(settingsAt);
    const guide = readRepo("../../packages/unsys-canvas/src/components/session-view/session-guide-panel.tsx");
    expect(guide).toContain("grid shrink-0 grid-cols-2");
    expect(guide).toContain("UNSYS_CANVAS_COMMAND_STRIPE_CLASS");
    expect(guide).not.toContain("auto-rows-fr");
    expect(guide).not.toContain("AutoLayoutToggle");
    expect(guide).not.toContain("UnsysCanvasDictateButton");
    expect(guide).not.toContain('command.id === "draw" && dictating');
    const plates = readRepo("../../packages/unsys-canvas/src/components/excalidraw-canvas/command-plate.tsx");
    expect(plates).toContain("UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS");
    expect(plates).toContain("UNSYS_CANVAS_COMMAND_STRIPE_CLASS");
    expect(plates).toContain("min-h-9");
    expect(plates).toContain("flex-row");
    expect(plates).not.toContain("AutoLayoutToggle");
    expect(app).not.toMatch(/command-dock/);
    expect(app).toContain("unsysCanvasStyleForTheme");
    expect(app).toContain("style={boardStyle}");
    expect(app).not.toMatch(/matchMedia/);
    const settings = readRepo("components/unsys-canvas-settings.tsx");
    expect(settings).toContain("WorkCanvasAutoDictationSettings");
    expect(app).toContain("autoDictationInHelp={false}");
  });
});
