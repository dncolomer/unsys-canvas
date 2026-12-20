"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cleanUnsysCanvasDictation } from "unsys-canvas";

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
    readonly [index: number]: { readonly isFinal?: boolean; readonly [index: number]: { transcript: string } };
  };
};

type SpeechCtor = new () => UnsysCanvasSpeechRecognition;

let speechCtorForTests: SpeechCtor | null | undefined;

export function setUnsysCanvasSpeechConstructorForTests(ctor: SpeechCtor | null | undefined) {
  speechCtorForTests = ctor;
}

export function getUnsysCanvasSpeechConstructor(): SpeechCtor | null {
  if (speechCtorForTests !== undefined) return speechCtorForTests;
  if (typeof window === "undefined") return null;
  const w = window as typeof window & {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function stopTracks(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => {
    track.stop();
  });
}

function transcriptFromEvent(event: UnsysCanvasSpeechEvent): string {
  const parts: string[] = [];
  for (let i = 0; i < event.results.length; i += 1) {
    const result = event.results[i];
    const piece = result?.[0]?.transcript;
    if (piece) parts.push(piece);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Dictate speech. The click must call this on the same tick so Chrome still
 * treats getUserMedia and SpeechRecognition.start as a user gesture.
 */
export function useUnsysCanvasSpeech() {
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const liveRef = useRef("");
  const shouldListenRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<UnsysCanvasSpeechRecognition | null>(null);

  const getLiveTranscript = useCallback(() => liveRef.current, []);

  const stop = useCallback(() => {
    shouldListenRef.current = false;
    try {
      recognitionRef.current?.abort();
    } catch {
      // Already stopped.
    }
    recognitionRef.current = null;
    stopTracks(streamRef.current);
    streamRef.current = null;
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = getUnsysCanvasSpeechConstructor();
    if (!Ctor || !shouldListenRef.current) return;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch {
        // already started
      }
      return;
    }
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US";
    recognition.onresult = (event) => {
      const next = cleanUnsysCanvasDictation(transcriptFromEvent(event));
      liveRef.current = next;
      setTranscript(next);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldListenRef.current = false;
      }
    };
    recognition.onend = () => {
      if (!shouldListenRef.current) return;
      window.setTimeout(() => {
        if (!shouldListenRef.current || !recognitionRef.current) return;
        try {
          recognitionRef.current.start();
        } catch {
          // Chrome rejects an immediate restart.
        }
      }, 280);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      // already started
    }
  }, []);

  const openMicrophone = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    void navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((stream) => {
        if (!shouldListenRef.current) {
          stopTracks(stream);
          return;
        }
        stopTracks(streamRef.current);
        streamRef.current = stream;
      })
      .catch(() => {
        // SpeechRecognition may still prompt, or the site already has access.
      });
  }, []);

  const onDictateActive = useCallback(
    (active: boolean) => {
      if (!active) {
        setListening(false);
        stop();
        return;
      }
      shouldListenRef.current = true;
      setListening(true);
      liveRef.current = "";
      setTranscript("");
      openMicrophone();
      startRecognition();
    },
    [openMicrophone, startRecognition, stop],
  );

  useEffect(() => () => stop(), [stop]);

  return {
    transcript,
    listening,
    getLiveTranscript,
    onDictateActive,
  };
}
