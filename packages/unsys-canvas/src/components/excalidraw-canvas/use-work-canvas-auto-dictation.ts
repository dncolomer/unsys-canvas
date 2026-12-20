"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyUnsysCanvasDictationSpeech,
  applyUnsysCanvasDictationTyping,
  readUnsysCanvasAutoDictation,
  setNativeTextareaValue,
  writeUnsysCanvasAutoDictation,
  type UnsysCanvasDictationField,
  type UnsysCanvasDictationMergeState,
} from "@/lib/work-canvas/work-canvas-auto-dictation";
import { useWorkCanvasSpeech } from "@/components/excalidraw-canvas/use-work-canvas-speech";

const BOARD_EDITOR = "textarea.excalidraw-wysiwyg";
const PROMPT_INPUT = "[data-unsys-canvas-prompt-input]";

function isDictationField(el: Element | null): el is HTMLTextAreaElement | HTMLInputElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement && (el.type === "text" || el.type === "search")) return true;
  return false;
}

function fieldFrom(el: HTMLTextAreaElement | HTMLInputElement): UnsysCanvasDictationField {
  return {
    value: el.value,
    cursor: el.selectionStart ?? el.value.length,
  };
}

export function useWorkCanvasAutoDictation(input: {
  hostRef: { current: HTMLElement | null };
  disabled?: boolean;
}) {
  const { hostRef, disabled = false } = input;
  const [enabled, setEnabledState] = useState(true);
  const speech = useWorkCanvasSpeech();
  const fieldRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const mergeRef = useRef<UnsysCanvasDictationMergeState>({ lastFinal: "" });
  const fieldStateRef = useRef<UnsysCanvasDictationField>({ value: "", cursor: 0 });

  useEffect(() => {
    setEnabledState(readUnsysCanvasAutoDictation());
  }, []);

  const setEnabled = useCallback(
    (next: boolean) => {
      setEnabledState(next);
      writeUnsysCanvasAutoDictation(next);
      if (!next) speech.setActive(false);
    },
    [speech],
  );

  const applyToField = useCallback((nextFinal: string) => {
    const el = fieldRef.current;
    if (!el || !el.isConnected) return;
    fieldStateRef.current = applyUnsysCanvasDictationTyping(
      fieldStateRef.current,
      el.value,
      el.selectionStart ?? el.value.length,
    );
    const applied = applyUnsysCanvasDictationSpeech(
      fieldStateRef.current,
      mergeRef.current,
      nextFinal,
    );
    mergeRef.current = applied.state;
    if (!applied.inserted) return;
    fieldStateRef.current = applied.field;
    setNativeTextareaValue(el, applied.field.value, applied.field.cursor);
  }, []);

  useEffect(() => {
    if (!speech.listening) return;
    applyToField(speech.finalTranscript);
  }, [applyToField, speech.finalTranscript, speech.listening]);

  useEffect(() => {
    if (disabled) {
      speech.setActive(false);
      fieldRef.current = null;
    }
  }, [disabled, speech]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element | null;
      if (!isDictationField(target)) return;
      const isBoard = target.matches(BOARD_EDITOR);
      const isPrompt = Boolean(target.closest(PROMPT_INPUT) || target.matches(PROMPT_INPUT));
      if (!isBoard && !isPrompt) return;
      fieldRef.current = target;
      fieldStateRef.current = fieldFrom(target);
      mergeRef.current = { lastFinal: "" };
      if (enabled && !speech.unsupported) speech.setActive(true);
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Element | null;
      if (next && isDictationField(next) && (next.matches(BOARD_EDITOR) || next.matches(PROMPT_INPUT))) {
        return;
      }
      fieldRef.current = null;
      speech.setActive(false);
    };
    const onInput = (event: Event) => {
      const target = event.target as Element | null;
      if (!isDictationField(target) || target !== fieldRef.current) return;
      fieldStateRef.current = applyUnsysCanvasDictationTyping(
        fieldStateRef.current,
        target.value,
        target.selectionStart ?? target.value.length,
      );
    };
    host.addEventListener("focusin", onFocusIn);
    host.addEventListener("focusout", onFocusOut);
    host.addEventListener("input", onInput, true);
    return () => {
      host.removeEventListener("focusin", onFocusIn);
      host.removeEventListener("focusout", onFocusOut);
      host.removeEventListener("input", onInput, true);
    };
  }, [disabled, enabled, hostRef, speech]);

  return {
    autoDictation: enabled,
    setAutoDictation: setEnabled,
    listening: speech.listening && enabled,
    interim: speech.interimTranscript,
    unsupported: speech.unsupported,
    denied: speech.denied,
  };
}
