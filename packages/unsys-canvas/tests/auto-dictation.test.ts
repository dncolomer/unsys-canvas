import { describe, expect, it } from "vitest";
import {
  applyUnsysCanvasDictationResult,
  applyUnsysCanvasDictationSpeech,
  applyUnsysCanvasDictationTyping,
  commitUnsysCanvasDictationInterim,
  emptyUnsysCanvasDictationMerge,
  emptyUnsysCanvasDictationSession,
  insertUnsysCanvasDictationFinal,
  readUnsysCanvasAutoDictation,
  reduceUnsysCanvasDictation,
  unsysCanvasDictationFinalDelta,
  unsysCanvasSpeechShouldRestart,
  writeUnsysCanvasAutoDictation,
  writeUnsysCanvasDictationEditor,
} from "@/lib/work-canvas/work-canvas-auto-dictation";
import { readRepo } from "./helpers/surface-source";

function fakeWysiwyg(initial = "") {
  const events: Event[] = [];
  const editor = {
    value: initial,
    selectionStart: initial.length,
    setSelectionRange(start: number) {
      editor.selectionStart = start;
    },
    dispatchEvent(event: Event) {
      events.push(event);
      return true;
    },
    events,
  };
  return editor;
}

function dictateIntoBoard(
  editor: ReturnType<typeof fakeWysiwyg>,
  speech: { final: string; interim: string },
  merge = emptyUnsysCanvasDictationMerge(),
) {
  const field = {
    value: editor.value,
    cursor: editor.selectionStart,
  };
  const applied = applyUnsysCanvasDictationResult(field, merge, speech);
  const event = writeUnsysCanvasDictationEditor(editor, applied.field);
  return { applied, event };
}

describe("auto-dictation merge", () => {
  it("defaults off and persists the toggle", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    expect(readUnsysCanvasAutoDictation(storage)).toBe(false);
    writeUnsysCanvasAutoDictation(false, storage);
    expect(readUnsysCanvasAutoDictation(storage)).toBe(false);
    writeUnsysCanvasAutoDictation(true, storage);
    expect(readUnsysCanvasAutoDictation(storage)).toBe(true);
  });

  it("inserts finalized speech at the caret without clobbering typed text", () => {
    const typed = applyUnsysCanvasDictationTyping({ value: "", cursor: 0 }, "hello", 5);
    const spoken = applyUnsysCanvasDictationSpeech(typed, emptyUnsysCanvasDictationMerge(), "world");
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

  it("writes live speech into the board editor at the caret, not a separate bar buffer", () => {
    const board = applyUnsysCanvasDictationTyping(
      { value: "", cursor: 0 },
      "Notes",
      5,
    );
    const live = applyUnsysCanvasDictationResult(board, emptyUnsysCanvasDictationMerge(), {
      final: "the slope",
      interim: "is",
    });
    expect(live.field.value).toBe("Notes the slope is");
    expect(live.state.interim).toBe("is");
    expect(live.state.interimAt).toBe(live.field.value.lastIndexOf("is"));
    const typedOver = applyUnsysCanvasDictationTyping(
      live.field,
      "Notes the slope is 2",
      20,
    );
    const next = applyUnsysCanvasDictationResult(
      typedOver,
      { ...live.state, interim: "", interimAt: null },
      { final: "the slope", interim: "" },
    );
    expect(next.field.value).toBe("Notes the slope is 2");
    expect(next.inserted).toBe("");
  });

  it("replaces only the bounded interim span so concurrent typing is kept", () => {
    const first = applyUnsysCanvasDictationResult(
      { value: "Q: ", cursor: 3 },
      emptyUnsysCanvasDictationMerge(),
      { final: "", interim: "hello" },
    );
    expect(first.field.value).toBe("Q: hello");
    const midType = applyUnsysCanvasDictationTyping(first.field, "Q: hello!", 9);
    const second = applyUnsysCanvasDictationResult(midType, {
      ...first.state,
      interim: "",
      interimAt: null,
    }, { final: "hello", interim: "there" });
    expect(second.field.value).toContain("hello!");
    expect(second.field.value).toContain("there");
    expect(second.field.value.startsWith("Q:")).toBe(true);
  });
});

describe("auto-dictation stops with the typing head", () => {
  it("does not restart recognition once the typing head is inactive", () => {
    expect(unsysCanvasSpeechShouldRestart(true, true)).toBe(true);
    expect(unsysCanvasSpeechShouldRestart(true, false)).toBe(false);
    expect(unsysCanvasSpeechShouldRestart(false, true)).toBe(false);
    expect(unsysCanvasSpeechShouldRestart(false, false)).toBe(false);
  });

  it("stops listening on tool change, editor unmount, and blur, and ignores later speech", () => {
    let session = reduceUnsysCanvasDictation(emptyUnsysCanvasDictationSession(), {
      type: "focus",
      field: { value: "", cursor: 0 },
    });
    session = reduceUnsysCanvasDictation(session, {
      type: "speech",
      final: "draw a circle",
      interim: "",
    });
    expect(session.listening).toBe(true);
    expect(session.field?.value).toContain("circle");

    const afterTool = reduceUnsysCanvasDictation(session, { type: "tool-change" });
    expect(afterTool.listening).toBe(false);
    expect(afterTool.field?.value).toContain("circle");
    const speechAfterTool = reduceUnsysCanvasDictation(afterTool, {
      type: "speech",
      final: "draw a circle extra",
      interim: "words",
    });
    expect(speechAfterTool.listening).toBe(false);
    expect(speechAfterTool.field?.value).toBe(afterTool.field?.value);

    session = reduceUnsysCanvasDictation(emptyUnsysCanvasDictationSession(), {
      type: "focus",
      field: { value: "hi", cursor: 2 },
    });
    const afterGone = reduceUnsysCanvasDictation(session, { type: "editor-gone" });
    expect(afterGone.listening).toBe(false);
    expect(
      reduceUnsysCanvasDictation(afterGone, { type: "speech", final: "nope", interim: "x" }).field?.value,
    ).toBe(afterGone.field?.value);

    session = reduceUnsysCanvasDictation(emptyUnsysCanvasDictationSession(), {
      type: "focus",
      field: { value: "prompt", cursor: 6 },
    });
    const afterBlur = reduceUnsysCanvasDictation(session, { type: "blur" });
    expect(afterBlur.listening).toBe(false);
  });

  it("commits finalized and interim-only dictation when clicking away, blurring, or switching tools", () => {
    for (const leave of ["blur", "editor-gone", "tool-change"] as const) {
      const finals = fakeWysiwyg();
      const spokenFinal = dictateIntoBoard(finals, { final: "the slope is two", interim: "" });
      expect(spokenFinal.event.type).toBe("input");
      expect(finals.value).toBe("the slope is two");
      let session = reduceUnsysCanvasDictation(emptyUnsysCanvasDictationSession(), {
        type: "focus",
        field: { value: "", cursor: 0 },
      });
      session = reduceUnsysCanvasDictation(session, {
        type: "speech",
        final: "the slope is two",
        interim: "",
      });
      const afterFinal = reduceUnsysCanvasDictation(session, { type: leave });
      const flushFinal = writeUnsysCanvasDictationEditor(finals, afterFinal.field!);
      expect(afterFinal.listening).toBe(false);
      expect(unsysCanvasSpeechShouldRestart(afterFinal.listening, false)).toBe(false);
      expect(afterFinal.field?.value).toBe("the slope is two");
      expect(finals.value).toBe("the slope is two");
      expect(flushFinal.type).toBe("input");
      expect(
        reduceUnsysCanvasDictation(afterFinal, {
          type: "speech",
          final: "the slope is two extra",
          interim: "lost",
        }).field?.value,
      ).toBe("the slope is two");

      const interims = fakeWysiwyg();
      const spokenInterim = dictateIntoBoard(interims, { final: "", interim: "hello world" });
      expect(spokenInterim.event.type).toBe("input");
      expect(interims.value).toBe("hello world");
      const committed = commitUnsysCanvasDictationInterim(
        spokenInterim.applied.field,
        spokenInterim.applied.state,
      );
      expect(committed.field.value).toBe("hello world");
      session = reduceUnsysCanvasDictation(emptyUnsysCanvasDictationSession(), {
        type: "focus",
        field: { value: "", cursor: 0 },
      });
      session = reduceUnsysCanvasDictation(session, {
        type: "speech",
        final: "",
        interim: "hello world",
      });
      expect(session.field?.value).toBe("hello world");
      expect(session.merge.interim).toBe("hello world");
      const afterInterim = reduceUnsysCanvasDictation(session, { type: leave });
      const flushInterim = writeUnsysCanvasDictationEditor(interims, afterInterim.field!);
      expect(afterInterim.listening).toBe(false);
      expect(unsysCanvasSpeechShouldRestart(afterInterim.listening, false)).toBe(false);
      expect(afterInterim.field?.value).toBe("hello world");
      expect(interims.value).toBe("hello world");
      expect(flushInterim.type).toBe("input");
      expect(afterInterim.merge.interim).toBe("");
    }
  });

  it("does not start the microphone from a focused board text", () => {
    const bar = readRepo("components/excalidraw-canvas/canvas-prompt-bar.tsx");
    const canvas = readRepo("components/ExcalidrawCanvas.tsx");
    const hook = readRepo("components/excalidraw-canvas/use-work-canvas-auto-dictation.ts");
    const speech = readRepo("components/excalidraw-canvas/use-work-canvas-speech.ts");
    const indicator = readRepo("components/session-view/unsys-canvas-mic-indicator.tsx");
    const tools = readRepo("components/session-view/work-canvas-board-tools.tsx");
    const settings = readRepo("components/session-view/work-canvas-auto-dictation-settings.tsx");
    const typing = readRepo("lib/work-canvas/work-canvas-auto-dictation.ts");
    expect(bar).not.toContain("autoDictationInterim");
    expect(canvas).not.toContain("autoDictationInterim");
    expect(canvas).toContain("UnsysCanvasMicIndicator");
    expect(canvas).toContain("syncUnsysDictatedTextOnWorkCanvas");
    expect(canvas).toContain("startFromUserGesture");
    expect(tools).not.toContain("data-unsys-canvas-auto-dictation");
    expect(settings).toContain("data-unsys-canvas-auto-dictation");
    expect(settings).toContain("UNSYS_CANVAS_AUTO_DICTATION_LISTENING");
    expect(settings).toContain("Speech becomes a Voice note");
    expect(settings).not.toContain("Focusing a board text");
    expect(typing).toContain("textarea.excalidraw-wysiwyg");
    expect(hook).toContain("startFromUserGesture");
    expect(hook).not.toContain("unsysCanvasActiveTypingHead");
    expect(hook).not.toContain("setNativeTextareaValue");
    expect(hook).toContain("UNSYS_CANVAS_MIC_HIDDEN_STOP_MS");
    expect(indicator).toContain("Mic on · transcribing voice");
    expect(indicator).toContain("data-unsys-canvas-mic-start");
    expect(speech).toContain("unsysCanvasSpeechShouldRestart");
    expect(speech).toContain("canRestart");
    expect(speech).toContain("recognition.onresult = null");
  });
});
