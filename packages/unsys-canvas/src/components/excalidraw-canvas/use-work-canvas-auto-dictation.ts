"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  UNSYS_CANVAS_MIC_HIDDEN_STOP_MS,
  emptyUnsysCanvasDictationMerge,
} from "@/lib/work-canvas/work-canvas-auto-dictation";
import { useWorkCanvasSpeech } from "@/components/excalidraw-canvas/use-work-canvas-speech";

/**
 * Microphone for the board. Off until the learner presses Dictate.
 * Focusing a text box does not start capture. Spoken words go onto a Voice
 * note, not into whichever text is selected.
 */
export function useWorkCanvasAutoDictation(input: {
  hostRef: { current: HTMLElement | null };
  disabled?: boolean;
}) {
  const { disabled = false } = input;
  const [armed, setArmed] = useState(false);
  const hiddenSinceRef = useRef<number | null>(null);
  const hiddenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armedRef = useRef(false);
  armedRef.current = armed && !disabled;

  const speech = useWorkCanvasSpeech({
    canRestart: () => armedRef.current && !disabled,
  });
  const speechRef = useRef(speech);
  speechRef.current = speech;

  const stop = useCallback(() => {
    armedRef.current = false;
    setArmed(false);
    speechRef.current.setActive(false);
  }, []);

  const startFromUserGesture = useCallback(() => {
    if (disabled) return;
    armedRef.current = true;
    setArmed(true);
    speechRef.current.setActive(true);
  }, [disabled]);

  const setEnabled = useCallback(
    (next: boolean) => {
      if (next) startFromUserGesture();
      else stop();
    },
    [startFromUserGesture, stop],
  );

  useEffect(() => {
    if (disabled) stop();
  }, [disabled, stop]);

  useEffect(() => {
    const onHide = () => {
      if (!armedRef.current) return;
      hiddenSinceRef.current = Date.now();
      if (hiddenTimerRef.current) window.clearTimeout(hiddenTimerRef.current);
      hiddenTimerRef.current = window.setTimeout(() => {
        hiddenTimerRef.current = null;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
          stop();
        }
      }, UNSYS_CANVAS_MIC_HIDDEN_STOP_MS);
    };
    const onShow = () => {
      hiddenSinceRef.current = null;
      if (hiddenTimerRef.current) {
        window.clearTimeout(hiddenTimerRef.current);
        hiddenTimerRef.current = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onHide();
      else onShow();
    };
    const onPageHide = () => stop();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      if (hiddenTimerRef.current) window.clearTimeout(hiddenTimerRef.current);
    };
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  return {
    autoDictation: armed,
    setAutoDictation: setEnabled,
    startFromUserGesture,
    stop,
    listening: speech.listening && armed,
    unsupported: speech.unsupported,
    denied: speech.denied,
    finalTranscript: speech.finalTranscript,
    interimTranscript: speech.interimTranscript,
    merge: emptyUnsysCanvasDictationMerge(),
  };
}
