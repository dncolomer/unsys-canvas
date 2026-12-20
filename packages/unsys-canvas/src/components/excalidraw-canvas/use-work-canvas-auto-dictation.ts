"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyUnsysCanvasDictationResult,
  applyUnsysCanvasDictationTyping,
  commitUnsysCanvasDictationInterim,
  emptyUnsysCanvasDictationMerge,
  readUnsysCanvasAutoDictation,
  setNativeTextareaValue,
  unsysCanvasActiveTypingHead,
  unsysCanvasIsTypingHead,
  writeUnsysCanvasAutoDictation,
  type UnsysCanvasDictationField,
  type UnsysCanvasDictationMergeState,
} from "@/lib/work-canvas/work-canvas-auto-dictation";
import { useWorkCanvasSpeech } from "@/components/excalidraw-canvas/use-work-canvas-speech";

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
  const fieldRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const mergeRef = useRef<UnsysCanvasDictationMergeState>(emptyUnsysCanvasDictationMerge());
  const fieldStateRef = useRef<UnsysCanvasDictationField>({ value: "", cursor: 0 });
  const writingRef = useRef(false);
  const enabledRef = useRef(true);
  enabledRef.current = enabled && !disabled;

  const typingHeadActive = useCallback(() => {
    const host = hostRef.current;
    if (!host || !enabledRef.current) return false;
    const el = unsysCanvasActiveTypingHead(host);
    return Boolean(el && el.isConnected);
  }, [hostRef]);

  const speech = useWorkCanvasSpeech({ canRestart: typingHeadActive });
  const speechRef = useRef(speech);
  speechRef.current = speech;

  useEffect(() => {
    setEnabledState(readUnsysCanvasAutoDictation());
  }, []);

  const detach = useCallback(() => {
    const el = fieldRef.current;
    if (el?.isConnected) {
      const fromDom = fieldFrom(el);
      const committed = commitUnsysCanvasDictationInterim(fromDom, mergeRef.current);
      fieldStateRef.current = committed.field;
      writingRef.current = true;
      setNativeTextareaValue(el, committed.field.value, committed.field.cursor);
      writingRef.current = false;
    }
    fieldRef.current = null;
    mergeRef.current = emptyUnsysCanvasDictationMerge();
    speechRef.current.setActive(false);
  }, []);

  const attach = useCallback((el: HTMLTextAreaElement | HTMLInputElement) => {
    const speechNow = speechRef.current;
    if (fieldRef.current !== el) {
      fieldRef.current = el;
      fieldStateRef.current = fieldFrom(el);
      mergeRef.current = emptyUnsysCanvasDictationMerge();
    }
    if (enabledRef.current && !speechNow.unsupported) speechNow.setActive(true);
  }, []);

  const setEnabled = useCallback(
    (next: boolean) => {
      setEnabledState(next);
      writeUnsysCanvasAutoDictation(next);
      enabledRef.current = next && !disabled;
      if (!next) detach();
      else {
        const el = unsysCanvasActiveTypingHead(hostRef.current);
        if (el) attach(el);
      }
    },
    [attach, detach, disabled, hostRef],
  );

  const writeField = useCallback((next: UnsysCanvasDictationField) => {
    const el = fieldRef.current;
    if (!el || !el.isConnected) return;
    fieldStateRef.current = next;
    if (el.value !== next.value || (el.selectionStart ?? next.cursor) !== next.cursor) {
      writingRef.current = true;
      setNativeTextareaValue(el, next.value, next.cursor);
      writingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!speech.listening) return;
    const el = fieldRef.current;
    if (!el || !el.isConnected) return;
    fieldStateRef.current = applyUnsysCanvasDictationTyping(
      fieldStateRef.current,
      el.value,
      el.selectionStart ?? el.value.length,
    );
    const applied = applyUnsysCanvasDictationResult(fieldStateRef.current, mergeRef.current, {
      final: speech.finalTranscript,
      interim: speech.interimTranscript,
    });
    mergeRef.current = applied.state;
    writeField(applied.field);
  }, [speech.finalTranscript, speech.interimTranscript, speech.listening, writeField]);

  useEffect(() => {
    if (disabled) detach();
  }, [detach, disabled]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || disabled) return;

    const syncFromDom = () => {
      const el = unsysCanvasActiveTypingHead(host);
      if (!el) {
        if (fieldRef.current || speechRef.current.listening) detach();
        return;
      }
      attach(el);
    };

    const onFocusIn = () => syncFromDom();
    const onFocusOut = () => {
      window.setTimeout(syncFromDom, 0);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target && unsysCanvasIsTypingHead(target)) return;
      detach();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") detach();
    };
    const onInput = (event: Event) => {
      if (writingRef.current) return;
      const target = event.target as Element | null;
      if (target !== fieldRef.current) return;
      if (!(target instanceof HTMLTextAreaElement) && !(target instanceof HTMLInputElement)) return;
      fieldStateRef.current = applyUnsysCanvasDictationTyping(
        fieldStateRef.current,
        target.value,
        target.selectionStart ?? target.value.length,
      );
      mergeRef.current = { ...mergeRef.current, interim: "", interimAt: null };
    };

    host.addEventListener("focusin", onFocusIn);
    host.addEventListener("focusout", onFocusOut);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    host.addEventListener("input", onInput, true);

    const observer = new MutationObserver(() => {
      const el = fieldRef.current;
      if (el && !el.isConnected) detach();
      else syncFromDom();
    });
    observer.observe(host, { childList: true, subtree: true });

    const poll = window.setInterval(syncFromDom, 80);

    return () => {
      host.removeEventListener("focusin", onFocusIn);
      host.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      host.removeEventListener("input", onInput, true);
      observer.disconnect();
      window.clearInterval(poll);
    };
  }, [attach, detach, disabled, hostRef]);

  return {
    autoDictation: enabled,
    setAutoDictation: setEnabled,
    listening: speech.listening && enabled,
    unsupported: speech.unsupported,
    denied: speech.denied,
  };
}
