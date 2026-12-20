import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasDictationSpeech,
  applyUnsysCanvasDictationTyping,
  insertUnsysCanvasDictationFinal,
  readUnsysCanvasAutoDictation,
  unsysCanvasDictationFinalDelta,
  writeUnsysCanvasAutoDictation,
} from "@/lib/work-canvas/work-canvas-auto-dictation";

describe("auto-dictation merge", () => {
  it("defaults on and persists the toggle", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    expect(readUnsysCanvasAutoDictation(storage)).toBe(true);
    writeUnsysCanvasAutoDictation(false, storage);
    expect(readUnsysCanvasAutoDictation(storage)).toBe(false);
    writeUnsysCanvasAutoDictation(true, storage);
    expect(readUnsysCanvasAutoDictation(storage)).toBe(true);
  });

  it("inserts finalized speech at the caret without clobbering typed text", () => {
    const typed = applyUnsysCanvasDictationTyping({ value: "", cursor: 0 }, "hello", 5);
    const spoken = applyUnsysCanvasDictationSpeech(typed, { lastFinal: "" }, "world");
    expect(spoken.field.value).toBe("hello world");
    expect(spoken.field.cursor).toBe(spoken.field.value.length);
    const moreType = applyUnsysCanvasDictationTyping(spoken.field, "hello world!", 12);
    const again = applyUnsysCanvasDictationSpeech(moreType, spoken.state, "world there");
    expect(again.field.value).toContain("hello world");
    expect(again.inserted).toBe("there");
    expect(again.field.value).toMatch(/there/);
  });

  it("merges concurrent typing in the middle of a field", () => {
    const field = insertUnsysCanvasDictationFinal({ value: "ab cd", cursor: 2 }, "XX");
    expect(field.value).toBe("ab XX cd");
    expect(field.cursor).toBeGreaterThan(2);
    expect(unsysCanvasDictationFinalDelta("one two", "one two three")).toBe("three");
    expect(unsysCanvasDictationFinalDelta("one two", "one two")).toBe("");
    expect(unsysCanvasDictationFinalDelta("one two three", "one two")).toBe("");
  });
});
