"use client";

import { useEffect, useRef } from "react";
import {
  CanvasPromptComposer,
  type CanvasPromptComposerHandle,
} from "@/components/excalidraw-canvas/canvas-prompt-composer";
import { WorkCanvasBookmarkButton } from "@/components/excalidraw-canvas/work-canvas-bookmark-button";
import { WorkCanvasFocusLatestToggle } from "@/components/excalidraw-canvas/work-canvas-focus-latest-toggle";
import { WorkCanvasMinimapToggle } from "@/components/excalidraw-canvas/work-canvas-minimap-chrome";
import { usePublishCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import { usePublishMarkDraft } from "@/components/session-view/session-policy-context";
import type { MarkMode } from "@/lib/session-marks";
import type { UnsysCanvasBookmark } from "@/lib/work-canvas/work-canvas-bookmarks";
import type { UnsysCanvasCommandId } from "@/lib/work-canvas/work-canvas-commands";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas";

/**
 * Persistent prompt composer plus the sidebar command bridge.
 * Dictation and typing share this box; it is not a canvas element.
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
  onClearMarker,
  markMode,
  markQuestions,
  markListKey,
  selectedMarkTexts,
  markSpeech,
  selectedElements,
  askInFlight,
  onSubmitPrompt,
  dictateListening = false,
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
  const composerHandle = useRef<CanvasPromptComposerHandle | null>(null);
  runCommandRef.current = handleQuickAction;
  clearCommandRef.current = setCommandText;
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
            start: () => composerHandle.current?.toggleMic(),
          }
        : null,
      prompt: {
        focus: () => composerHandle.current?.focus(),
        blur: () => composerHandle.current?.blur(),
        toggleMic: () => composerHandle.current?.toggleMic(),
        isFocused: () => Boolean(composerHandle.current?.isFocused()),
      },
      pointer: null,
      craft: null,
      autoLayout: null,
    });
  }, [
    canvasSelectionActive,
    dictateOn,
    dictateTranscript,
    getLiveTranscript,
    markerPainting,
    markerStrokeCount,
    publishCommands,
  ]);
  useEffect(() => () => publishCommands(null), [publishCommands]);
  if (viewModeEnabled) return null;
  return (
    <CanvasPromptComposer
      selectedElements={selectedElements}
      dictateTranscript={dictateTranscript}
      dictateListening={dictateListening}
      getLiveTranscript={getLiveTranscript}
      onDictateActive={onDictateActive}
      autoDictation={autoDictation}
      onAutoDictationChange={onAutoDictationChange}
      autoDictationListening={autoDictationListening}
      autoDictationUnsupported={autoDictationUnsupported}
      autoDictationDenied={autoDictationDenied}
      markerStrokeCount={markerStrokeCount}
      onClearMarker={onClearMarker}
      askInFlight={askInFlight}
      onSubmit={onSubmitPrompt}
      handleRef={composerHandle}
      dockStart={
        <>
          {onToggleMap ? (
            <WorkCanvasMinimapToggle enabled={mapEnabled} onToggle={onToggleMap} />
          ) : null}
          {onToggleFocusLatest ? (
            <WorkCanvasFocusLatestToggle enabled={focusLatestEnabled} onToggle={onToggleFocusLatest} />
          ) : null}
          {onSaveNextBookmark && onJumpBookmark && onRenameBookmark && onDeleteBookmark && onBackBookmark ? (
            <WorkCanvasBookmarkButton
              bookmarks={bookmarks}
              canGoBack={canGoBack}
              onSaveNext={onSaveNextBookmark}
              onJump={onJumpBookmark}
              onRename={onRenameBookmark}
              onDelete={onDeleteBookmark}
              onBack={onBackBookmark}
            />
          ) : null}
        </>
      }
    />
  );
}
