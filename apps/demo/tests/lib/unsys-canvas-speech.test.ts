import { describe, expect, it } from "vitest";
import { readRepo } from "../helpers/surface-source";

describe("unsys-canvas dictate microphone", () => {
  it("requests the microphone from the dictate click, then starts speech recognition", () => {
    const speech = readRepo("lib/unsys-canvas-speech.ts");
    expect(speech).toContain("getUserMedia");
    expect(speech).toContain("audio: true");
    expect(speech).toContain("openMicrophone()");
    expect(speech).toContain("startRecognition()");
    expect(speech.indexOf("openMicrophone()")).toBeLessThan(speech.indexOf("startRecognition()"));
    expect(speech).toContain("webkitSpeechRecognition");
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("useUnsysCanvasSpeech");
    expect(app).toContain("onDictateActive={speech.onDictateActive}");
    expect(app).toContain("dictateListening={speech.listening}");
    expect(speech).toContain("setListening(false)");
    const hook = readRepo("../../packages/unsys-canvas/src/components/excalidraw-canvas/use-work-canvas-auto-dictation.ts");
    const settings = readRepo("../../packages/unsys-canvas/src/components/session-view/work-canvas-auto-dictation-settings.tsx");
    const demoSettings = readRepo("components/unsys-canvas-settings.tsx");
    expect(hook).toContain("speechNow.setActive(true)");
    expect(hook).toContain("unsysCanvasActiveTypingHead");
    expect(settings).toContain("data-unsys-canvas-auto-dictation");
    expect(demoSettings).toContain("WorkCanvasAutoDictationSettings");
    expect(settings).not.toContain("data-unsys-canvas-canvas-dictate-run");
  });
});
