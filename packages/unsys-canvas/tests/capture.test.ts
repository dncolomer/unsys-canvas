import { describe, expect, it } from "vitest";
import { UnsysCanvasEventCollector } from "../src/lib/events";
import { serializeUnsysCanvasScene } from "../src/lib/work-canvas/work-canvas";
import {
  buildCaptureSessionExport,
  createCaptureStore,
  createMemoryKvAdapter,
  filterCaptureEvents,
  isUnsysCanvasCaptureLogShortcut,
  isUnsysCanvasCaptureLogSlash,
  nextCaptureHash,
  parseUnsysCanvasCaptureSchemaJson,
  stripCaptureEventPayload,
  UnsysCanvasCaptureRecorder,
  UNSYS_CANVAS_CAPTURE_FORMAT_VERSION,
  UNSYS_CANVAS_CAPTURE_GENESIS_HASH,
  verifyCaptureHashChain,
} from "../src/lib/capture";

function scene(elements: object[], appState: object = {}) {
  return serializeUnsysCanvasScene({
    elements,
    appState: { zoom: { value: 1 }, scrollX: 0, scrollY: 0, selectedElementIds: {}, activeTool: { type: "selection" }, ...appState },
    files: {},
  });
}

describe("capture hash chain", () => {
  it("hashes canonical event JSON onto the previous hash", async () => {
    const event = { seq: 1, ts: 10, type: "session:start", payload: {} };
    const hash = await nextCaptureHash(UNSYS_CANVAS_CAPTURE_GENESIS_HASH, event);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const again = await nextCaptureHash(UNSYS_CANVAS_CAPTURE_GENESIS_HASH, event);
    expect(again).toBe(hash);
    const other = await nextCaptureHash(UNSYS_CANVAS_CAPTURE_GENESIS_HASH, { ...event, ts: 11 });
    expect(other).not.toBe(hash);
    const chained = [
      { ...event, hash },
      { seq: 2, ts: 11, type: "idle", payload: { durationMs: 4000 }, hash: await nextCaptureHash(hash, { seq: 2, ts: 11, type: "idle", payload: { durationMs: 4000 } }) },
    ];
    expect(await verifyCaptureHashChain(chained)).toEqual({ ok: true, brokenAt: null });
    chained[1]!.payload = { durationMs: 1 };
    expect((await verifyCaptureHashChain(chained)).ok).toBe(false);
  });
});

describe("capture schema validation", () => {
  it("accepts a v1 schema and reports inline errors", () => {
    const ok = parseUnsysCanvasCaptureSchemaJson(
      JSON.stringify({
        schemaVersion: 1,
        name: "Course notebook",
        version: "1.0.0",
        excludeEventTypes: ["viewport:changed"],
        fields: [{ id: "learner", label: "Learner identifier", kind: "text" }],
      }),
    );
    expect(ok.ok).toBe(true);
    expect(ok.schema?.name).toBe("Course notebook");
    const bad = parseUnsysCanvasCaptureSchemaJson(JSON.stringify({ schemaVersion: 2, fields: "nope" }));
    expect(bad.ok).toBe(false);
    expect(bad.issues.some((issue) => issue.path === "/schemaVersion")).toBe(true);
    expect(bad.issues.some((issue) => issue.path === "/name")).toBe(true);
  });
});

describe("event filtering and export shape", () => {
  it("keeps session markers and applies include/exclude", () => {
    const events = [
      { seq: 1, ts: 1, type: "session:start" as const, payload: {} },
      { seq: 2, ts: 2, type: "viewport:changed" as const, payload: {} },
      { seq: 3, ts: 3, type: "element:added" as const, payload: { id: "a" } },
      { seq: 4, ts: 4, type: "session:end" as const, payload: {} },
    ];
    const filtered = filterCaptureEvents(events, {
      includeEventTypes: ["element:added", "viewport:changed"],
      excludeEventTypes: ["viewport:changed"],
    });
    expect(filtered.map((event) => event.type)).toEqual(["session:start", "element:added", "session:end"]);
    const exported = buildCaptureSessionExport({
      sessionId: "11111111-1111-4111-8111-111111111111",
      startedAt: 1,
      endedAt: 4,
      label: "lab",
      problemAsSeen: "on the board",
      schema: { mode: "none", extraFields: { course: "phys" } },
      events: filtered.map((event) => ({ ...event, hash: "ab" })),
    });
    expect(exported.formatVersion).toBe(UNSYS_CANVAS_CAPTURE_FORMAT_VERSION);
    expect(exported.problemAsSeen).toBe("on the board");
    expect(exported.schema.extraFields).toEqual({ course: "phys" });
    expect(exported.events[0]?.hash).toBe("ab");
  });

  it("strips keys and key-shaped strings", () => {
    const cleaned = stripCaptureEventPayload({
      apiKey: "xai-secretvalue",
      text: "Bearer abc.def",
      nested: { token: "sk-abcdefghijklmnop" },
    });
    expect(JSON.stringify(cleaned)).not.toMatch(/xai-secretvalue|sk-abcdefghijklmnop|Bearer abc/);
    expect(cleaned.apiKey).toBe("[redacted]");
  });
});

describe("process-preserving collector", () => {
  it("does not collapse deletions, undo, redo, or revisions", () => {
    const collector = new UnsysCanvasEventCollector({ batchMs: 5000 });
    collector.reset(scene([{ id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: false }]));
    const first = collector.observeScene(
      scene([{ id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: false, strokeColor: "#fff" }]),
    );
    const second = collector.observeScene(
      scene([{ id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: false, strokeColor: "#f00" }]),
    );
    const deleted = collector.observeScene(
      scene([{ id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: true }]),
    );
    const history = [...collector.history("undo"), ...collector.history("redo")];
    expect(first.filter((event) => event.type === "element:updated")).toHaveLength(1);
    expect(second.filter((event) => event.type === "element:updated")).toHaveLength(1);
    expect(deleted.some((event) => event.type === "element:deleted")).toBe(true);
    expect(history.map((event) => event.type)).toEqual(["undo", "redo"]);
    expect(first[0]?.seq).not.toBe(second[0]?.seq);
  });

  it("throttles text edits to ~500ms with before and after", () => {
    let now = 1000;
    const collector = new UnsysCanvasEventCollector({ now: () => now });
    collector.reset(scene([{ id: "t", type: "text", x: 0, y: 0, text: "a", originalText: "a", isDeleted: false }]));
    const first = collector.observeScene(
      scene([{ id: "t", type: "text", x: 0, y: 0, text: "ab", originalText: "ab", isDeleted: false }]),
    );
    now = 1200;
    const second = collector.observeScene(
      scene([{ id: "t", type: "text", x: 0, y: 0, text: "abc", originalText: "abc", isDeleted: false }]),
    );
    expect([...first, ...second].filter((event) => event.type === "text:edited")).toHaveLength(0);
    now = 1600;
    const third = collector.observeScene(
      scene([{ id: "t", type: "text", x: 0, y: 0, text: "abcd", originalText: "abcd", isDeleted: false }]),
    );
    const edited = [...third, ...collector.flush()].filter((event) => event.type === "text:edited");
    expect(edited.length).toBeGreaterThanOrEqual(1);
    expect(edited[0]?.payload.from).toBe("a");
    expect(String(edited[edited.length - 1]?.payload.to)).toContain("abc");
  });

  it("groups pointer samples into one stroke", () => {
    const collector = new UnsysCanvasEventCollector();
    collector.pointer({ x: 0, y: 0, button: "down" });
    collector.pointer({ x: 4, y: 1, button: "down" });
    collector.pointer({ x: 8, y: 2, button: "down" });
    const events = collector.pointer({ x: 10, y: 3, button: "up" });
    const strokes = events.filter((event) => event.type === "stroke");
    expect(strokes).toHaveLength(1);
    expect(strokes[0]?.payload.pointCount).toBeGreaterThanOrEqual(2);
    expect(events.some((event) => event.type === "element:moved")).toBe(false);
  });
});

describe("recorder idle, replies, export", () => {
  it("inserts idle after 3s and writes a hashed session", async () => {
    let now = 10_000;
    const store = createCaptureStore(createMemoryKvAdapter());
    const recorder = new UnsysCanvasCaptureRecorder({
      store,
      now: () => now,
      createId: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      idleMs: 3000,
      schedule: (fn) => setTimeout(fn, 999_999),
      unschedule: (id) => clearTimeout(id),
    });
    await recorder.start({
      label: "lab",
      problemAsSeen: "find the force",
      schema: { mode: "none", extraFields: {} },
    });
    await recorder.append([
      { seq: 0, ts: now, type: "element:added", payload: { id: "a", type: "text" } },
    ]);
    now = 14_000;
    await recorder.append([{ seq: 0, ts: now, type: "tool:changed", payload: { to: "text" } }]);
    await recorder.end();
    const session = await store.get("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(session?.formatVersion).toBe(1);
    expect(session?.events.some((event) => event.type === "idle")).toBe(true);
    expect(session?.events.every((event) => /^[0-9a-f]{64}$/.test(event.hash))).toBe(true);
    expect(await verifyCaptureHashChain(session!.events)).toEqual({ ok: true, brokenAt: null });
    expect(JSON.stringify(session)).not.toMatch(/apiKey|xai-/i);
  });
});

describe("capture log shortcut", () => {
  it("uses Ctrl/Cmd+Shift+D and /log, not plain D or Ctrl+D", () => {
    expect(isUnsysCanvasCaptureLogShortcut({ key: "d", code: "KeyD", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false })).toBe(false);
    expect(isUnsysCanvasCaptureLogShortcut({ key: "d", code: "KeyD", metaKey: false, ctrlKey: true, altKey: false, shiftKey: false })).toBe(false);
    expect(isUnsysCanvasCaptureLogShortcut({ key: "d", code: "KeyD", metaKey: false, ctrlKey: true, altKey: false, shiftKey: true })).toBe(true);
    expect(isUnsysCanvasCaptureLogShortcut({ key: "d", code: "KeyD", metaKey: true, ctrlKey: false, altKey: false, shiftKey: true })).toBe(true);
    expect(isUnsysCanvasCaptureLogSlash("/log")).toBe(true);
    expect(isUnsysCanvasCaptureLogSlash("/run")).toBe(false);
  });
});
