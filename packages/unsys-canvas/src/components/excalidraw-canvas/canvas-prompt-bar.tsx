"use client";

import { useEffect, useRef } from "react";
import { usePublishCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import { usePublishMarkDraft } from "@/components/session-view/session-policy-context";
import type { MarkMode } from "@/lib/session-marks";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import type { UnsysCanvasCommandId } from "@/lib/work-canvas/work-canvas-commands";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

/**
 * Headless command-bridge publisher. The bottom prompt composer is gone;
 * Map, Latest, Bookmarks, and Auto-dictation live in the Commands sidebar.
 * Props stay so hosts that still pass them do not break.
 */
export function CanvasPromptBar({
  canvasSelectionActive,
  handleQuickAction,
  setCommandText,
  dictateTranscript,
  getLiveTranscript,
  viewModeEnabled,
  onDictateActive,
  autoDictation = true,
  onAutoDictationChange,
  autoDictationListening = false,
  autoDictationUnsupported = false,
  autoDictationDenied = false,
  markerStrokeCount = 0,
  markerPainting = false,
  markMode,
  markQuestions,
  markListKey,
  selectedMarkTexts,
  markSpeech,
  mapEnabled = false,
  onToggleMap,
  focusLatestEnabled = false,
  onToggleFocusLatest,
  bookmarks = [],
  canGoBack = false,
  onSaveNextBookmark,
  onJumpBookmark,
  onRenameBookmark,
  onDeleteBookmark,
  onBackBookmark,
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
  onDictateActive?: (active: boolean) => void;
  autoDictation?: boolean;
  onAutoDictationChange?: (value: boolean) => void;
  autoDictationListening?: boolean;
  autoDictationUnsupported?: boolean;
  autoDictationDenied?: boolean;
  markerStrokeCount?: number;
  markerPainting?: boolean;
  onClearMarker?: () => void;
  markMode?: MarkMode | null;
  markQuestions?: readonly { id?: string | null; text?: string | null }[];
  markListKey?: string | null;
  selectedMarkTexts: string[];
  markSpeech: string;
  selectedElements: UnsysCanvasElement[];
  onSubmitPrompt: (
    text: string,
    opts: { selected: UnsysCanvasElement[]; keepQuestion: boolean },
  ) => void;
  mapEnabled?: boolean;
  onToggleMap?: () => void;
  focusLatestEnabled?: boolean;
  onToggleFocusLatest?: () => void;
  bookmarks?: readonly UnsysCanvasBookmark[];
  canGoBack?: boolean;
  onSaveNextBookmark?: (name?: string) => unknown;
  onJumpBookmark?: (slot: number) => void;
  onRenameBookmark?: (slot: number, name: string) => void;
  onDeleteBookmark?: (slot: number) => void;
  onBackBookmark?: () => void;
}) {
  const publishDraft = usePublishMarkDraft();
  const publishCommands = usePublishCanvasCommandApi();
  const runCommandRef = useRef(handleQuickAction);
  const clearCommandRef = useRef(setCommandText);
  const dictateActiveRef = useRef(onDictateActive);
  const autoDictationRef = useRef(autoDictation);
  const setAutoDictationRef = useRef(onAutoDictationChange);
  runCommandRef.current = handleQuickAction;
  clearCommandRef.current = setCommandText;
  dictateActiveRef.current = onDictateActive;
  autoDictationRef.current = autoDictation;
  setAutoDictationRef.current = onAutoDictationChange;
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
  const toggleAutoDictation = () => {
    setAutoDictationRef.current?.(!autoDictationRef.current);
  };
  useEffect(() => {
    publishCommands({
      selectionActive: canvasSelectionActive,
      markerActive: markerPainting,
      markerHasStrokes: markerStrokeCount > 0,
      run(id) {
        clearCommandRef.current("");
        runCommandRef.current(id);
      },
      dictate: dictateOn
        ? {
            transcript: dictateTranscript ?? "",
            getLiveTranscript,
            onActive: (active) => dictateActiveRef.current?.(active),
            start: () => toggleAutoDictation(),
          }
        : null,
      prompt: {
        focus: () => {},
        blur: () => {},
        toggleMic: () => toggleAutoDictation(),
        isFocused: () => false,
      },
      board:
        viewModeEnabled || !onToggleMap || !onToggleFocusLatest || !onSaveNextBookmark
          ? null
          : {
              autoDictation,
              setAutoDictation: (value) => onAutoDictationChange?.(value),
              autoDictationListening,
              autoDictationUnsupported,
              autoDictationDenied,
              mapEnabled,
              toggleMap: onToggleMap,
              focusLatestEnabled,
              toggleFocusLatest: onToggleFocusLatest,
              bookmarks,
              canGoBack,
              saveNextBookmark: onSaveNextBookmark,
              jumpBookmark: onJumpBookmark ?? (() => {}),
              renameBookmark: onRenameBookmark ?? (() => {}),
              deleteBookmark: onDeleteBookmark ?? (() => {}),
              backBookmark: onBackBookmark ?? (() => {}),
            },
      pointer: null,
      craft: null,
      autoLayout: null,
    });
  }, [
    autoDictation,
    autoDictationDenied,
    autoDictationListening,
    autoDictationUnsupported,
    bookmarks,
    canGoBack,
    canvasSelectionActive,
    dictateOn,
    dictateTranscript,
    focusLatestEnabled,
    getLiveTranscript,
    mapEnabled,
    markerPainting,
    markerStrokeCount,
    onAutoDictationChange,
    onBackBookmark,
    onDeleteBookmark,
    onJumpBookmark,
    onRenameBookmark,
    onSaveNextBookmark,
    onToggleFocusLatest,
    onToggleMap,
    publishCommands,
    viewModeEnabled,
  ]);
  useEffect(() => () => publishCommands(null), [publishCommands]);
  return null;
}
