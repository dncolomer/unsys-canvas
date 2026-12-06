"use client";

import { useEffect, useRef } from "react";
import { usePublishCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import { usePublishMarkDraft } from "@/components/session-view/session-policy-context";
import type { MarkMode } from "@/lib/session-marks";
import type { UnsysCanvasCommandId } from "@/lib/work-canvas/work-canvas-commands";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

/**
 * Headless host for the sidebar command bridge.
 * The old floating, dockable command plate is gone — commands live on the rail.
 */
export function CanvasPromptBar({
  canvasSelectionActive,
  handleQuickAction,
  setCommandText,
  dictateTranscript,
  getLiveTranscript,
  viewModeEnabled,
  writeDictatedText,
  onDictateActive,
  pointerActive = false,
  onTogglePointer,
  markMode,
  markQuestions,
  markListKey,
  selectedMarkTexts,
  markSpeech,
}: {
  askInFlight: number;
  canvasSelectionActive: boolean;
  submitCommand: () => void;
  commandText: string;
  setCommandText: (value: string) => void;
  handleQuickAction: (id: UnsysCanvasCommandId, selected?: UnsysCanvasElement[]) => void;
  dictateTranscript?: string;
  dictateListening?: boolean;
  getLiveTranscript?: () => string;
  viewModeEnabled?: boolean;
  writeDictatedText: (text: string, commit: boolean) => UnsysCanvasElement[];
  onDictateActive?: (active: boolean) => void;
  pointerActive?: boolean;
  onTogglePointer?: () => void;
  markMode?: MarkMode | null;
  markQuestions?: readonly { id?: string | null; text?: string | null }[];
  markListKey?: string | null;
  selectedMarkTexts: string[];
  markSpeech: string;
}) {
  const publishDraft = usePublishMarkDraft();
  const publishCommands = usePublishCanvasCommandApi();
  const runCommandRef = useRef(handleQuickAction);
  const clearCommandRef = useRef(setCommandText);
  const writeDictatedRef = useRef(writeDictatedText);
  const dictateActiveRef = useRef(onDictateActive);
  runCommandRef.current = handleQuickAction;
  clearCommandRef.current = setCommandText;
  writeDictatedRef.current = writeDictatedText;
  dictateActiveRef.current = onDictateActive;
  const questionKey = (markQuestions ?? [])
    .map((question) => `${question.id || ""}:${question.text || ""}`)
    .join("|");
  const selectionKey = selectedMarkTexts.join("\n");
  useEffect(() => {
    if (!markMode) {
      publishDraft(null);
      return;
    }
    publishDraft({
      mode: markMode,
      questions: markQuestions ?? [],
      listKey: markListKey ?? null,
      selectionActive: canvasSelectionActive,
      selectedTexts: selectedMarkTexts,
      speech: markSpeech,
    });
  }, [
    canvasSelectionActive,
    markSpeech,
    publishDraft,
    questionKey,
    selectionKey,
    markListKey,
    markMode,
    markQuestions,
    selectedMarkTexts,
  ]);
  const dictateOn = dictateTranscript !== undefined && !viewModeEnabled;
  const togglePointerRef = useRef(onTogglePointer);
  togglePointerRef.current = onTogglePointer;
  useEffect(() => {
    publishCommands({
      selectionActive: canvasSelectionActive,
      run(id) {
        clearCommandRef.current("");
        runCommandRef.current(id);
      },
      dictate: dictateOn
        ? {
            transcript: dictateTranscript ?? "",
            getLiveTranscript,
            write: (text, commit) => {
              writeDictatedRef.current(text, commit);
            },
            run: (text) => {
              const selected = writeDictatedRef.current(text, true);
              if (!selected.length) return;
              runCommandRef.current("draw", selected);
            },
            onActive: (active) => dictateActiveRef.current?.(active),
          }
        : null,
      pointer: togglePointerRef.current
        ? {
            active: pointerActive,
            toggle: () => togglePointerRef.current?.(),
          }
        : null,
      craft: null,
      autoLayout: null,
    });
  }, [
    canvasSelectionActive,
    dictateOn,
    dictateTranscript,
    getLiveTranscript,
    pointerActive,
    publishCommands,
  ]);
  useEffect(() => () => publishCommands(null), [publishCommands]);
  return null;
}
