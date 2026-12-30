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
 * Latest is a Commands tile, bookmarks live in the Board section, and
 * Auto-dictation lives in Settings. Props stay so hosts that still pass them do not break.
 */
export function CanvasPromptBar({
  canvasSelectionActive,
  handleQuickAction,
  setCommandText,
  dictateTranscript,
  getLiveTranscript,
  viewModeEnabled,
  onDictateActive,
  autoDictation = false,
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
  const handlersRef = useRef({
    run: handleQuickAction,
    clearCommand: setCommandText,
    onDictateActive,
    getLiveTranscript,
    onAutoDictationChange,
    onToggleMap,
    onToggleFocusLatest,
    onSaveNextBookmark,
    onJumpBookmark,
    onRenameBookmark,
    onDeleteBookmark,
    onBackBookmark,
  });
  handlersRef.current = {
    run: handleQuickAction,
    clearCommand: setCommandText,
    onDictateActive,
    getLiveTranscript,
    onAutoDictationChange,
    onToggleMap,
    onToggleFocusLatest,
    onSaveNextBookmark,
    onJumpBookmark,
    onRenameBookmark,
    onDeleteBookmark,
    onBackBookmark,
  };
  const autoDictationRef = useRef(autoDictation);
  autoDictationRef.current = autoDictation;
  const bookmarksRef = useRef(bookmarks);
  bookmarksRef.current = bookmarks;
  const questionKey = (markQuestions ?? [])
    .map((question) => `${question.id || ""}:${question.text || ""}`)
    .join("|");
  const selectionKey = selectedMarkTexts.join("\n");
  const bookmarkKey = bookmarks.map((row) => `${row.slot}:${row.name}`).join("|");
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
  const boardReady = Boolean(!viewModeEnabled && onToggleMap && onToggleFocusLatest && onSaveNextBookmark);
  useEffect(() => {
    const h = handlersRef.current;
    publishCommands({
      selectionActive: canvasSelectionActive,
      markerActive: markerPainting,
      markerHasStrokes: markerStrokeCount > 0,
      focusLatestActive: focusLatestEnabled,
      run(id) {
        h.clearCommand("");
        h.run(id);
      },
      dictate: dictateOn
        ? {
            transcript: dictateTranscript ?? "",
            getLiveTranscript: () => h.getLiveTranscript?.() ?? "",
            onActive: (active) => h.onDictateActive?.(active),
            start: () => h.onAutoDictationChange?.(!autoDictationRef.current),
          }
        : null,
      prompt: {
        focus: () => {},
        blur: () => {},
        toggleMic: () => h.onAutoDictationChange?.(!autoDictationRef.current),
        isFocused: () => false,
      },
      board: boardReady
        ? {
            autoDictation,
            setAutoDictation: (value) => h.onAutoDictationChange?.(value),
            autoDictationListening,
            autoDictationUnsupported,
            autoDictationDenied,
            mapEnabled,
            toggleMap: () => h.onToggleMap?.(),
            focusLatestEnabled,
            toggleFocusLatest: () => h.onToggleFocusLatest?.(),
            bookmarks: bookmarksRef.current,
            canGoBack,
            saveNextBookmark: (name) => h.onSaveNextBookmark?.(name),
            jumpBookmark: (slot) => h.onJumpBookmark?.(slot),
            renameBookmark: (slot, name) => h.onRenameBookmark?.(slot, name),
            deleteBookmark: (slot) => h.onDeleteBookmark?.(slot),
            backBookmark: () => h.onBackBookmark?.(),
          }
        : null,
      pointer: null,
      craft: null,
      autoLayout: null,
    });
  }, [
    autoDictation,
    autoDictationDenied,
    autoDictationListening,
    autoDictationUnsupported,
    boardReady,
    bookmarkKey,
    canGoBack,
    canvasSelectionActive,
    dictateOn,
    dictateTranscript,
    focusLatestEnabled,
    mapEnabled,
    markerPainting,
    markerStrokeCount,
    publishCommands,
    viewModeEnabled,
  ]);
  useEffect(() => () => publishCommands(null), [publishCommands]);
  return null;
}
