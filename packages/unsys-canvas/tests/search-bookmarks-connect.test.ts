import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasAskReply,
  buildUnsysCanvasCommandPrompt,
  convertToExcalidrawElements,
  emptyUnsysCanvasBookmarksState,
  extractUnsysCanvasCommandContext,
  getUnsysCanvasCommand,
  isUnsysCanvasKnownCommandId,
  jumpBackUnsysCanvasBookmark,
  jumpUnsysCanvasBookmark,
  placeUnsysCanvasConnectReply,
  readUnsysCanvasBookmarks,
  restoreUnsysCanvasOrigins,
  runUnsysCanvasCommand,
  saveUnsysCanvasBookmark,
  serializeUnsysCanvasScene,
  snapshotUnsysCanvasOrigins,
  unsysCanvasBookmarkDigitFromEvent,
  unsysCanvasBookmarkKeyAction,
  nextFreeUnsysCanvasBookmarkSlot,
  renameUnsysCanvasBookmark,
  deleteUnsysCanvasBookmark,
  unsysCanvasBookmarkShortcutLabels,
  unsysCanvasConnectTargetAt,
  unsysCanvasConnectablePiece,
  unsysCanvasSearchEntries,
  UNSYS_CANVAS_ASK_SELECTION_LABEL,
  UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY,
  UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY,
  UNSYS_CANVAS_CONNECT_PROMPT,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import { UnsysCanvasEventCollector, UNSYS_CANVAS_EVENT_TYPES } from "../src/lib/events";
import {
  UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE,
  UNSYS_CANVAS_SHORTCUT_TABLE,
} from "@/lib/work-canvas/work-canvas-shortcuts";
import { readExcalidrawSurface } from "./helpers/surface-source";

import { emptyUnsysCanvasBookmarksState as sceneBookmarksEmpty } from "@/lib/work-canvas/work-canvas-bookmarks";

function sceneOf(elements: UnsysCanvasElement[], appState: Record<string, unknown> = {}): UnsysCanvasScene {
  return serializeUnsysCanvasScene({ elements, appState, files: {} });
}

describe("unified search", () => {
  it("ranks commands, board text, bookmarks, and Ask about selection", () => {
    const [a, b] = convertToExcalidrawElements([
      { type: "text", text: "gravity wells", x: 0, y: 0 },
      { type: "text", text: "orbital period", x: 80, y: 0 },
    ]);
    const rows = unsysCanvasSearchEntries({
      query: "grav",
      extras: [{ id: "host-note", label: "Host note" }],
      elements: [a!, b!],
      bookmarks: [
        {
          id: "bm-1",
          slot: 1,
          name: "Gravity cluster",
          scrollX: 0,
          scrollY: 0,
          zoom: 1,
        },
      ],
      hasSelection: true,
    });
    expect(rows.some((row) => row.kind === "text" && /gravity/i.test(row.label))).toBe(true);
    expect(rows.some((row) => row.kind === "bookmark" && row.bookmarkSlot === 1)).toBe(true);
    const simplify = unsysCanvasSearchEntries({ query: "simp" });
    expect(simplify[0]?.commandId).toBe("simplify");
    const ask = unsysCanvasSearchEntries({ query: "ask", hasSelection: true });
    expect(ask.some((row) => row.label === UNSYS_CANVAS_ASK_SELECTION_LABEL)).toBe(true);
    expect(
      unsysCanvasSearchEntries({ query: "ask about" }).some(
        (row) => row.label === UNSYS_CANVAS_ASK_SELECTION_LABEL,
      ),
    ).toBe(true);
    expect(
      unsysCanvasSearchEntries({
        query: "host",
        extras: [{ id: "host-note", label: "Host note" }],
      }).some((row) => row.commandId === "host-note"),
    ).toBe(true);
  });
});

describe("bookmarks", () => {
  it("saves into appState so serialize keeps them with the board", () => {
    const saved = saveUnsysCanvasBookmark(emptyUnsysCanvasBookmarksState(), {
      slot: 2,
      view: { scrollX: 40, scrollY: -12, zoom: 1.5 },
      name: "Cluster",
      elementId: "el-1",
    });
    const scene = sceneOf([], {
      [UNSYS_CANVAS_BOOKMARKS_APP_STATE_KEY]: {
        items: saved.state.items,
        lastView: null,
      },
    });
    const roundTrip = readUnsysCanvasBookmarks(serializeUnsysCanvasScene(scene).appState);
    expect(roundTrip.items).toHaveLength(1);
    expect(roundTrip.items[0]).toMatchObject({
      slot: 2,
      name: "Cluster",
      scrollX: 40,
      zoom: 1.5,
      elementId: "el-1",
    });
    const jumped = jumpUnsysCanvasBookmark(roundTrip, roundTrip.items[0]!, {
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
    });
    expect(jumped.lastView).toMatchObject({ scrollX: 0, zoom: 1 });
    const back = jumpBackUnsysCanvasBookmark(jumped, {
      scrollX: 40,
      scrollY: -12,
      zoom: 1.5,
    });
    expect(back?.target).toMatchObject({ scrollX: 0, zoom: 1 });
  });

  it("reads Alt digit shortcuts from event.code (Option+digit gives special characters on macOS)", () => {
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit3", altKey: true })).toEqual({ slot: 3, shift: false });
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit1", altKey: true, shiftKey: true })).toEqual({
      slot: 1,
      shift: true,
    });
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit0", altKey: true })).toEqual({ slot: 0, shift: false });
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit2", altKey: true, metaKey: true })).toBeNull();
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit2", altKey: true, ctrlKey: true })).toBeNull();
    // event.key is ignored: on macOS Alt+2 reports "™".
    expect(unsysCanvasBookmarkDigitFromEvent({ code: "Digit2", altKey: true, key: "™" } as never)).toEqual({
      slot: 2,
      shift: false,
    });
  });

  it("never intercepts plain digits or Shift+digit, so Excalidraw tool switching is untouched", () => {
    for (let d = 0; d <= 9; d++) {
      expect(unsysCanvasBookmarkKeyAction({ code: `Digit${d}` })).toBeNull();
      expect(unsysCanvasBookmarkKeyAction({ code: `Digit${d}`, shiftKey: true })).toBeNull();
    }
  });

  it("maps Alt+1..9 to jump, Alt+Shift+1..9 to save, Alt+0 to jump back", () => {
    expect(unsysCanvasBookmarkKeyAction({ code: "Digit2", altKey: true })).toEqual({ kind: "jump", slot: 2 });
    expect(unsysCanvasBookmarkKeyAction({ code: "Digit2", altKey: true, shiftKey: true })).toEqual({
      kind: "save",
      slot: 2,
    });
    expect(unsysCanvasBookmarkKeyAction({ code: "Digit0", altKey: true })).toEqual({ kind: "back" });
    expect(unsysCanvasBookmarkKeyAction({ code: "KeyS", altKey: true })).toBeNull();
  });

  it("stays out of text fields and IME composition", () => {
    const event = { code: "Digit2", altKey: true };
    expect(unsysCanvasBookmarkKeyAction(event, { tagName: "INPUT" })).toBeNull();
    expect(unsysCanvasBookmarkKeyAction(event, { tagName: "textarea" })).toBeNull();
    expect(unsysCanvasBookmarkKeyAction(event, { tagName: "DIV", isContentEditable: true })).toBeNull();
    expect(unsysCanvasBookmarkKeyAction({ ...event, isComposing: true }, { tagName: "DIV" })).toBeNull();
    expect(unsysCanvasBookmarkKeyAction(event, { tagName: "DIV" })).toEqual({ kind: "jump", slot: 2 });
  });

  it("registers the listener in the capture phase and only prevents default for the Alt combos", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../src/components/excalidraw-canvas/use-work-canvas-bookmarks.ts"),
      "utf8",
    );
    expect(source).toContain('window.addEventListener("keydown", onKey, true)');
    expect(source).toContain('window.removeEventListener("keydown", onKey, true)');
    const preventAt = source.indexOf("event.preventDefault()");
    expect(preventAt).toBeGreaterThan(source.indexOf("if (!action) return;"));
  });
});

describe("connect", () => {
  it("is a registry model command with its own prompt", () => {
    expect(getUnsysCanvasCommand("connect")?.label).toBe("Connect");
    expect(getUnsysCanvasCommand("connect")?.needsModel).toBe(true);
    expect(isUnsysCanvasKnownCommandId("connect")).toBe(true);
    const [left, right] = convertToExcalidrawElements([
      { type: "text", text: "mass", x: 0, y: 0 },
      { type: "text", text: "weight", x: 240, y: 0 },
    ]);
    const scene = sceneOf([left!, right!]);
    const run = runUnsysCanvasCommand({
      action: "connect",
      scene,
      selectedElements: [left!, right!],
    });
    expect(run.ask?.kind).toBe("connect");
    expect(run.ask?.prompt).toBe(UNSYS_CANVAS_CONNECT_PROMPT);
    const context = extractUnsysCanvasCommandContext({
      commandId: "connect",
      scene,
      selectedElements: [left!, right!],
    });
    const prompt = buildUnsysCanvasCommandPrompt("connect", context);
    expect(prompt.messages[1]?.content).toMatch(/how do they relate/i);
  });

  it("places a short note between two pieces with arrows from both", () => {
    const [left, right] = convertToExcalidrawElements([
      { type: "text", text: "cause", x: 0, y: 40 },
      { type: "text", text: "effect", x: 400, y: 40 },
    ]);
    const scene = sceneOf([left!, right!]);
    const next = placeUnsysCanvasConnectReply(scene, [left!, right!], {
      text: "One follows the other.",
      turnId: "connect-test",
    });
    const added = next.elements.filter((el) => el.id !== left!.id && el.id !== right!.id && !el.isDeleted);
    expect(added.some((el) => String(el.originalText || el.text || "").includes("follows"))).toBe(true);
    const arrows = added.filter((el) => el.type === "arrow");
    expect(arrows.length).toBe(2);
    expect(arrows.every((el) => el.customData?.[UNSYS_CANVAS_CONNECT_CUSTOM_DATA_KEY])).toBe(true);
    const applied = applyUnsysCanvasAskReply({
      kind: "connect",
      live: scene,
      selectedElements: [left!, right!],
      payload: { text: "They name the same idea.", turnId: "connect-ask" },
    });
    expect(
      applied.elements.some((el) => String(el.originalText || el.text || "").includes("same idea")),
    ).toBe(true);
  });

  it("does not connect a quick overlap; restore origins and hit-test the target", () => {
    const [left, right] = convertToExcalidrawElements([
      { type: "text", text: "alpha", x: 0, y: 0, width: 80, height: 40 },
      { type: "text", text: "beta", x: 200, y: 0, width: 80, height: 40 },
    ]);
    expect(unsysCanvasConnectablePiece(left!)).toBe(true);
    const origins = snapshotUnsysCanvasOrigins([left!]);
    const moved = sceneOf([{ ...left!, x: 200, y: 0 }, right!]);
    const restored = restoreUnsysCanvasOrigins(moved, origins);
    expect(restored.elements.find((el) => el.id === left!.id)?.x).toBe(0);
    const hit = unsysCanvasConnectTargetAt(restored.elements, { x: 220, y: 10 }, new Set([left!.id]));
    expect(hit?.id).toBe(right!.id);
    const miss = unsysCanvasConnectTargetAt(restored.elements, { x: 20, y: 10 }, new Set([left!.id]));
    expect(miss).toBeNull();
  });
});

describe("new events", () => {
  it("emits bookmark save/jump without dropping command events", () => {
    const collector = new UnsysCanvasEventCollector();
    const events = [
      ...collector.bookmarkSave({ id: "bm-1", slot: 1, name: "Home" }),
      ...collector.bookmarkJump({ id: "bm-1", slot: 1 }),
      ...collector.command("connect", { selectedElements: [{ id: "a" }, { id: "b" }] }),
    ];
    expect(events.map((event) => event.type)).toEqual(["bookmark:save", "bookmark:jump", "command:run"]);
    expect(UNSYS_CANVAS_EVENT_TYPES).toEqual(expect.arrayContaining(["bookmark:save", "bookmark:jump"]));
  });
});

describe("surface wiring", () => {
  it("reuses Excalidraw's command palette and minimap instead of forking them", () => {
    const surface = readExcalidrawSurface();
    expect(surface).toContain("CommandPalette");
    expect(surface).toContain("customCommandPaletteItems");
    expect(surface).toContain("minimapEnabled");
    expect(surface).toContain("commandPalette");
    expect(surface).toContain("UNSYS_CANVAS_CONNECT_DWELL_MS");
    expect(surface).toContain("bookmarkSave");
    expect(surface).toContain("bookmarkJump");
    expect(surface).toContain("Show capture log");
    expect(surface).toContain("toggleCaptureLog");
    expect(surface).toContain("isUnsysCanvasCaptureLogSlash");
    expect(surface).toContain('window.addEventListener("keydown", onKey, true)');
    expect(surface).not.toMatch(/openLesson|openlesson/i);
  });
});

describe("bookmark button helpers", () => {
  const view = { scrollX: 0, scrollY: 0, zoom: 1 };
  it("saves to the lowest free slot and reports when all nine are used", () => {
    let state = sceneBookmarksEmpty();
    expect(nextFreeUnsysCanvasBookmarkSlot(state)).toBe(1);
    state = saveUnsysCanvasBookmark(state, { slot: 1, view }).state;
    state = saveUnsysCanvasBookmark(state, { slot: 3, view }).state;
    expect(nextFreeUnsysCanvasBookmarkSlot(state)).toBe(2);
    for (let n = 1; n <= 9; n++) state = saveUnsysCanvasBookmark(state, { slot: n as never, view }).state;
    expect(nextFreeUnsysCanvasBookmarkSlot(state)).toBeNull();
  });

  it("renames (empty falls back to the slot number) and deletes, keeping the jump-back view", () => {
    let state = saveUnsysCanvasBookmark(sceneBookmarksEmpty(), { slot: 2, view, name: "Proof" }).state;
    state = { ...state, lastView: view };
    state = renameUnsysCanvasBookmark(state, 2, "  Lemma  ");
    expect(state.items[0]?.name).toBe("Lemma");
    state = renameUnsysCanvasBookmark(state, 2, "   ");
    expect(state.items[0]?.name).toBe("2");
    state = deleteUnsysCanvasBookmark(state, 2);
    expect(state.items).toHaveLength(0);
    expect(state.lastView).toEqual(view);
  });

  it("shows the Alt shortcuts next to each slot", () => {
    expect(unsysCanvasBookmarkShortcutLabels(4)).toEqual({ jump: "Alt+4", save: "Alt+Shift+4" });
  });

  it("popover lists save, jump, rename, delete and back, and opens above the prompt widget", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../src/components/excalidraw-canvas/work-canvas-bookmark-button.tsx"),
      "utf8",
    );
    for (const hook of [
      "data-unsys-canvas-bookmark-save",
      "data-unsys-canvas-bookmark-jump",
      "data-unsys-canvas-bookmark-rename",
      "data-unsys-canvas-bookmark-delete",
      "data-unsys-canvas-bookmark-back",
      "Bookmark this view",
    ]) {
      expect(source).toContain(hook);
    }
    expect(source).toContain("bottom-full");
    expect(source).toContain("unsysCanvasPromptPanelOffsetLeftPx");
    expect(source).toContain("data-unsys-canvas-prompt-frame");
    expect(source).toContain("z-[60]");
    expect(source).toContain("--unsys-canvas-prompt-panel-clearance");
    expect(source).not.toContain("mb-8");
    expect(source).not.toContain("bottom-3 left-[17rem]");
    expect(source).not.toMatch(/openlesson|skill|scoring|profiling|landed|full privacy|anonymous/i);
  });
});

describe("shortcut table", () => {
  const root = path.resolve(__dirname, "../../..");
  it("lists every shortcut the package handles", () => {
    const keys = UNSYS_CANVAS_SHORTCUT_TABLE.map((row) => row.keys).join("\n");
    for (const needle of [
      "Cmd+K",
      "Alt+Shift+1–9",
      "Alt+1–9",
      "Alt+0",
      "Bookmarks button",
      "Map button",
      "Shift while dragging",
      "hold about half a second",
      "Alt-drag",
      "Edit, highlight, drag",
      "Double-click",
      "Right-click",
      "Esc",
      "Alt+S / B / C / D / R / P",
      "Alt+G",
      "Alt+.",
      "Alt+J",
      "/",
      "Alt+M",
      "Cmd+Shift+D",
    ]) {
      expect(keys).toContain(needle);
    }
    expect(UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE).toMatch(/Cmd\/Ctrl\+F/);
    expect(UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE).toMatch(/number keys/);
  });

  it("is rendered by the cheat sheet and repeated in the README", () => {
    const sheet = readFileSync(
      path.resolve(__dirname, "../src/components/session-view/session-command-cheatsheet.tsx"),
      "utf8",
    );
    expect(sheet).toContain("UNSYS_CANVAS_SHORTCUT_TABLE");
    expect(sheet).toContain("UNSYS_CANVAS_EXCALIDRAW_SHORTCUTS_NOTE");
    const readme = readFileSync(path.join(root, "README.md"), "utf8");
    for (const row of UNSYS_CANVAS_SHORTCUT_TABLE) {
      expect(readme).toContain(`| ${row.keys} | ${row.action} |`);
    }
  });

  it("keeps product copy free of banned words", () => {
    const text = UNSYS_CANVAS_SHORTCUT_TABLE.map((row) => `${row.keys} ${row.action}`).join(" ");
    expect(text).not.toMatch(/openlesson|skill|scoring|profiling|landed|full privacy|anonymous|cheat/i);
  });
});
