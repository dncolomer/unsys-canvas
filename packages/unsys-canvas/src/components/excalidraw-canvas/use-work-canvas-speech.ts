"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { unsysCanvasSpeechShouldRestart } from "@/lib/work-canvas/work-canvas-auto-dictation";

export type UnsysCanvasSpeechRecognition = EventTarget & {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: UnsysCanvasSpeechEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

export type UnsysCanvasSpeechEvent = Event & {
  readonly results: {
    readonly length: number;
    readonly [index: number]: {
      readonly isFinal?: boolean;
      readonly [index: number]: { transcript: string };
    };
  };
};

type SpeechCtor = new () => UnsysCanvasSpeechRecognition;

let speechCtorForTests: SpeechCtor | null | undefined;

export function setUnsysCanvasPackageSpeechConstructorForTests(ctor: SpeechCtor | null | undefined) {
  speechCtorForTests = ctor;
}

export function getUnsysCanvasPackageSpeechConstructor(): SpeechCtor | null {
  if (speechCtorForTests !== undefined) return speechCtorForTests;
  if (typeof window === "undefined") return null;
  const w = window as typeof window & {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function transcriptFromEvent(event: UnsysCanvasSpeechEvent): { final: string; interim: string } {
  const finals: string[] = [];
  const interims: string[] = [];
  for (let i = 0; i < event.results.length; i += 1) {
    const result = event.results[i];
    const piece = result?.[0]?.transcript;
    if (!piece) continue;
    if (result.isFinal) finals.push(piece);
    else interims.push(piece);
  }
  return {
    final: finals.join(" ").replace(/\s+/g, " ").trim(),
    interim: interims.join(" ").replace(/\s+/g, " ").trim(),
  };
}

export function useWorkCanvasSpeech(input?: { canRestart?: () => boolean }) {
  const canRestartRef = useRef(input?.canRestart);
  canRestartRef.current = input?.canRestart;
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [denied, setDenied] = useState(false);
  const shouldListenRef = useRef(false);
  const recognitionRef = useRef<UnsysCanvasSpeechRecognition | null>(null);

  const stop = useCallback(() => {
    shouldListenRef.current = false;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      try {
        recognition.abort();
      } catch {
        /* already stopped */
      }
    }
    setListening(false);
    setInterimTranscript("");
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = getUnsysCanvasPackageSpeechConstructor();
    if (!Ctor) {
      setUnsupported(true);
      setListening(false);
      return;
    }
    if (!shouldListenRef.current) return;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch {
        /* already started */
      }
      return;
    }
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US";
    recognition.onresult = (event) => {
      if (!shouldListenRef.current) return;
      const next = transcriptFromEvent(event);
      setFinalTranscript(next.final);
      setInterimTranscript(next.interim);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldListenRef.current = false;
        setDenied(true);
        setListening(false);
      }
    };
    recognition.onend = () => {
      const typingHeadActive = canRestartRef.current ? canRestartRef.current() : true;
      if (!unsysCanvasSpeechShouldRestart(shouldListenRef.current, typingHeadActive)) {
        shouldListenRef.current = false;
        setListening(false);
        setInterimTranscript("");
        return;
      }
      window.setTimeout(() => {
        const still = canRestartRef.current ? canRestartRef.current() : true;
        if (!unsysCanvasSpeechShouldRestart(shouldListenRef.current, still) || !recognitionRef.current) {
          shouldListenRef.current = false;
          setListening(false);
          return;
        }
        try {
          recognitionRef.current.start();
          setListening(true);
        } catch {
          /* Chrome rejects an immediate restart */
        }
      }, 280);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      /* already started */
    }
  }, []);

  const setActive = useCallback(
    (active: boolean) => {
      if (!active) {
        stop();
        return;
      }
      const Ctor = getUnsysCanvasPackageSpeechConstructor();
      if (!Ctor) {
        setUnsupported(true);
        return;
      }
      if (shouldListenRef.current && recognitionRef.current) return;
      setDenied(false);
      shouldListenRef.current = true;
      setFinalTranscript("");
      setInterimTranscript("");
      startRecognition();
    },
    [startRecognition, stop],
  );

  useEffect(() => () => stop(), [stop]);

  return {
    finalTranscript,
    interimTranscript,
    listening,
    unsupported,
    denied,
    setActive,
    stop,
  };
}
