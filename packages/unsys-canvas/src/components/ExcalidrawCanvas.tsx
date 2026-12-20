"use client";

import {
  useRef,
  useCallback,
  useState,
  useEffect,
  useMemo,
  useImperativeHandle,
  type ReactNode,
  type Ref,
} from "react";
import { useI18n } from "@/lib/i18n";
import type { MarkMode } from "@/lib/session-marks";
import { bindUnsysCanvasSurfaceEditorEvents, bindUnsysCanvasSurfaceWheelZoom } from "@/lib/session-compact-window";
import { UNSYS_CANVAS_TIMER_RESET_LOADING_MS } from "@/lib/work-canvas/work-canvas-timer";
import {
  unsysCanvasCommandByShortcut,
  unsysCanvasCommandShortcutKeyFromEvent,
  type UnsysCanvasHostCommand,
} from "@/lib/work-canvas/work-canvas-commands";
import { CanvasPromptBar } from "@/components/excalidraw-canvas/canvas-prompt-bar";
import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import {
  installUnsysCanvasContextMenu,
  unsysCanvasContextMenuEntries,
} from "@/lib/work-canvas/work-canvas-context-menu";
import {
  usePublishCanvasEvents,
  useCanvasBranchSlot,
  useCanvasPolicyInferences,
  useCanvasPolicySuggestion,
} from "@/components/session-view/session-policy-context";
import {
  openBranchQuestions as questionsFromBranch,
  type CanvasBranchModel,
} from "@/lib/session-branch-model";
import { CanvasSubmitBar } from "@/components/excalidraw-canvas/canvas-submit-bar";
import { CanvasThinkingChips } from "@/components/excalidraw-canvas/canvas-thinking-chips";
import {
  UnsysExcalidrawErrorBoundary,
  UnsysExcalidrawMount,
} from "@/components/excalidraw-canvas/work-canvas-excalidraw-mount";
import { openCanvasScene, sanitizeSceneData } from "@/components/excalidraw-canvas/sanitize-scene";
import {
  acknowledgeUnsysCanvasXaiNotes,
  acceptUnsysCanvasGhosts,
  convertToExcalidrawElements,
  dismissUnsysCanvasGhosts,
  placeUnsysCanvasGhostNotes,
  placeUnsysCanvasGhostTurn,
  promoteUnsysCanvasGhostsOnEdit,
  unpackUnsysCanvasCrystallize,
  settleUnsysCanvasIncoming,
  unsysCanvasEmptyNearbyOrigin,
  unsysCanvasPromptMode,
  unsysCanvasEmptyNearbyOriginWithReserved,
  unsysCanvasCenterScroll,
  unsysCanvasContentBounds,
  UNSYS_CANVAS_STROKE_COLOR,
  unsysCanvasHasLiveElements,
  unsysCanvasRestyleChromeInk,
  unsysCanvasLiveVersionSignature,
  unsysCanvasPersistSignature,
  unsysCanvasShouldRestoreEmptyBoard,
  unsysCanvasThinkingOverlayStyle,
  unsysCanvasZoomAtPoint,
  unsysCanvasZoomValue,
  unsysCanvasPointerNextTool,
  unsysCanvasPointerToolActive,
  unsysCanvasMergeFiles,
  pasteUnsysCanvasElements,
  runUnsysCanvasModelAsk,
  type UnsysCanvasAskKind,
  type UnsysCanvasElement,
  type UnsysCanvasFiles,
  type UnsysCanvasScene,
  type UnsysCanvasSkeleton,
  type UnsysCanvasRunModel,
} from "@/lib/work-canvas/work-canvas";
import { assertCanvasModel } from "@/lib/require-onask";
import {
  UnsysCanvasEventCollector,
  unsysCanvasGestureBusy,
  type UnsysCanvasEvent,
} from "@/lib/work-canvas/work-canvas-idle";
import {
  commitScene,
  exportWorkCanvasPngDataUrl,
  followViewport,
  liveSceneElements,
  liveWorkCanvasScene,
  setLiveActiveTool,
  type LiveExcalidrawAPI,
  type LiveExcalidrawAppState,
} from "@/components/excalidraw-canvas/excalidraw-api";
import { useWorkCanvasThinking } from "@/components/excalidraw-canvas/use-work-canvas-thinking";
import { useWorkCanvasCommands } from "@/components/excalidraw-canvas/use-work-canvas-commands";
import { useWorkCanvasLaser } from "@/components/excalidraw-canvas/use-work-canvas-laser";
import { useWorkCanvasLatex } from "@/components/excalidraw-canvas/use-work-canvas-latex";
import { useWorkCanvasFragments } from "@/components/excalidraw-canvas/use-work-canvas-fragments";
import { useWorkCanvasBookmarks } from "@/components/excalidraw-canvas/use-work-canvas-bookmarks";
import { useWorkCanvasConnect } from "@/components/excalidraw-canvas/use-work-canvas-connect";
import { useWorkCanvasFocusLatest } from "@/components/excalidraw-canvas/use-work-canvas-focus-latest";
import {
  WorkCanvasFocusLatestChip,
  WorkCanvasFocusLatestHint,
} from "@/components/excalidraw-canvas/work-canvas-focus-latest-toggle";
import { WorkCanvasMinimapChrome } from "@/components/excalidraw-canvas/work-canvas-minimap-chrome";
import type { UnsysCanvasPaletteActions } from "@/components/excalidraw-canvas/work-canvas-command-palette";
import type { UnsysCanvasCaptureProps } from "@/lib/capture/capture-config";
import { useWorkCanvasCapture } from "@/components/capture/use-work-canvas-capture";
import { UnsysCanvasCaptureLogPanel } from "@/components/capture/capture-log-panel";
import { shouldHandleCaptureLogShortcut } from "@/lib/capture/shortcut";
import { WorkCanvasLatexLayer } from "@/components/excalidraw-canvas/work-canvas-latex-layer";
import { WorkCanvasSpatialChrome } from "@/components/excalidraw-canvas/work-canvas-spatial-chrome";
import { formatUnsysCanvasSpatialContext } from "@/lib/work-canvas/work-canvas-spatial-graph";
import { unsysCanvasTensionPins } from "@/lib/work-canvas/work-canvas-tension";
import { unsysCanvasSemanticTethers } from "@/lib/work-canvas/work-canvas-tethers";
import {
  deleteUnsysCanvasRegionBookmark,
  exportUnsysCanvasRegionMarkdown,
  readUnsysCanvasRegionBookmarks,
  saveUnsysCanvasRegionBookmark,
  type UnsysCanvasRegionBookmark,
} from "@/lib/work-canvas/work-canvas-region-bookmarks";
import { evaluateUnsysCanvasMath, plotUnsysCanvasFn, unsysCanvasPlotPolyline } from "@/lib/work-canvas/work-canvas-math";
import { looksLikeUnsysCanvasMathSource, resolveUnsysCanvasMathPrompt } from "@/lib/work-canvas/work-canvas-math-prompt";
import {
  readUnsysCanvasSpatialFeaturePrefs,
  resolveUnsysCanvasSpatialFeatures,
  unsysCanvasSpatialHostLocked,
  writeUnsysCanvasSpatialFeaturePrefs,
  type UnsysCanvasSpatialFeatureId,
  type UnsysCanvasSpatialFeatures,
} from "@/lib/work-canvas/work-canvas-spatial-features";
import { UNSYS_CANVAS_SPATIAL_TOOL_IDS } from "@/lib/work-canvas/work-canvas-slash";
import { usePublishSpatialToolsApi } from "@/components/session-view/spatial-tools-context";
import { isUnsysCanvasGhostElement } from "@/lib/work-canvas/work-canvas-ghosts";
import { UNSYS_CANVAS_GHOST_POKE_STROKE } from "@/lib/work-canvas/work-canvas-ghosts";
import {
  UNSYS_CANVAS_LIVE_VIEW_BACKGROUND,
  unsysCanvasWithLiveTransparentFill,
} from "@/lib/work-canvas/work-canvas-latex";
import { UnsysLaserToolbarSlot } from "@/components/excalidraw-canvas/laser-toolbar-slot";
import { useWorkCanvasCollaboration } from "@/components/collaboration/use-work-canvas-collaboration";
import {
  CanvasCollabNamePrompt,
  CanvasCollabToast,
  CanvasInviteButton,
  CANVAS_INVITE_FLOATING_CLASS,
  type UnsysCanvasTopRightContext,
} from "@/components/collaboration/canvas-collab-chrome";
import { unsysCanvasEditingElementIds } from "@/lib/collaboration/collab-reconcile";
import type { UnsysCanvasCollaborationAdapter } from "@/lib/collaboration/collab-types";
import {
  UnsysCanvasPresenceStore,
  focusUnsysCanvasControl,
  mergeUnsysCanvasCollaborators,
  type UnsysCanvasHandle,
} from "@/lib/presence";
import {
  applyUnsysCanvasBoardWrites,
  unsysCanvasSpawnRegionCamera,
  UNSYS_CANVAS_NOT_OWNER,
  type UnsysCanvasBoardEditPolicy,
  type UnsysCanvasBoardWriteRejection,
  type UnsysCanvasSpawnRegion,
} from "@/lib/board-policy";
import {
  parseUnsysCanvasStyle,
  unsysCanvasBoardExcalidrawChrome,
  unsysCanvasResolvedTheme,
  type UnsysCanvasStyle,
} from "@/lib/canvas-style";
import "@excalidraw/excalidraw/index.css";
import "@/styles/excalidraw-theme.css";

export interface ExcalidrawCanvasProps {
  initialData?: string;
  initialSceneData?: UnsysCanvasScene | null;
  onCanvasChange?: (data: string) => void;
  onSceneChange?: (data: UnsysCanvasScene) => void;
  onSubmitBoard?: (dataUrl?: string | null) => Promise<void> | void;
  canSubmitBoard?: boolean;
  /** Override default "I'm Done Drawing" label (e.g. Project Mode "To solution"). */
  submitLabel?: string;
  /** When nonce changes, merge these elements onto the live board via commitScene. */
  applyElements?: readonly unknown[] | null;
  applyElementsNonce?: string | number | null;
  /** Binary files for applyElements (image fileId). Merged into the live board. */
  applyFiles?: UnsysCanvasFiles | null;
  /** Ids to drop before merging applyElements (loading-placeholder replace). */
  applyRemoveElementIds?: readonly string[] | null;
  /** On open, center these marks (`customData.focusRole`) instead of the whole board. */
  openFocusRole?: string | null;
  /** When false, merging elements does not pan the camera. */
  scrollAppliedElements?: boolean;
  /** Classified Work-canvas event (draw/move/rotate/delete/Commands/board prompt). */
  onEvent?: (events: UnsysCanvasEvent[]) => void;
  onAsk?: (input: {
    prompt: string;
    selectedElements: UnsysCanvasElement[];
    scene: UnsysCanvasScene;
    kind?: UnsysCanvasAskKind;
  }) => Promise<{
    text: string;
    elements?: UnsysCanvasSkeleton[] | null;
    origin?: { x?: number; y?: number } | null;
    raw?: string | null;
  }>;
  runModel?: UnsysCanvasRunModel;
  /** Remounts the board when this identity changes. */
  boardId?: string | null;
  /**
   * Saved-board id or hash used to persist bookmarks in localStorage.
   * Distinct from `boardId`, which is only a remount key.
   */
  bookmarkBoardId?: string | null;
  /** Ask/XAI in-flight (Verify wait, Learn send) — same overlay chip as ask-about-selection. */
  askBusy?: boolean;
  /**
   * Purity clock. Canvas chunk load and an in-flight XAI reply are waits,
   * not learner silence. Omitted on surfaces that do not score silence.
   */
  onLearnerWaitChange?: (wait: { canvasLoading: boolean; waitingForAskReply: boolean }) => void;
  /**
   * Live speech-bar text. Pass it (even when empty) to show the mic in the
   * prompt box. Omit it on boards with no microphone.
   */
  dictateTranscript?: string;
  /** True while the microphone is live. */
  dictateListening?: boolean;
  /** Live think-aloud text without re-rendering the board on every speech tick. */
  getLiveTranscript?: () => string;
  /**
   * Fires when the prompt-box microphone is turned on or off. Omitted callers
   * keep the existing transcript feed and do not start a recognizer.
   */
  onDictateActive?: (active: boolean) => void;
  /** When nonce changes, replace the live board (timer expiry reset). */
  replaceScene?: UnsysCanvasScene | null;
  replaceSceneNonce?: string | number | null;
  /** Read-only board (Scout thank-you / frozen canvas). */
  viewModeEnabled?: boolean;
  /**
   * Calibrate, Learn, or Verify. The four buttons are the work.
   * Omit on boards that are not one of those sessions.
   */
  markMode?: MarkMode;
  markQuestions?: readonly { id?: string | null; text?: string | null }[];
  /** Session and chapter. Growing questions inside one key keeps the presses. */
  markListKey?: string | null;
  /** Host style tokens and board chrome. Missing fields use package defaults. */
  style?: UnsysCanvasStyle | null;
  sidebarStyle?: UnsysCanvasStyle | null;
  /** Always apply fill, ink, zen, and grid (preview / authoring). */
  liveCanvasChrome?: boolean;
  extraCommands?: readonly UnsysCanvasHostCommand[];
  spatialFeatures?: UnsysCanvasSpatialFeatures | null;
  /**
   * Byte-pipe adapter for live collaboration. The package encrypts scene and
   * pointer payloads with the room key from the URL fragment.
   */
  collaboration?: UnsysCanvasCollaborationAdapter | null;
  /** Show the Invite control. Hosts that render their own share UI can hide it. */
  invite?: boolean;
  /** Shown on a disabled Invite control when no adapter is configured. */
  inviteHint?: string | null;
  /**
   * Host menu pinned to the board's top-right corner. When given it replaces the
   * built-in Invite button, and the host places Invite itself (see
   * `CanvasInviteButton` with `floating={false}`). It renders even when `invite`
   * is false, so a host can show Boards or Save without a share control.
   */
  topRight?: (context: UnsysCanvasTopRightContext) => ReactNode;
  /** Offline session log in this browser. Off unless the host turns it on. */
  capture?: UnsysCanvasCaptureProps | null;
  /** Host team stamp written into `customData.owner_team` / `last_edited_by`. */
  teamId?: string | null;
  /** Local write gate. Server policy stays with the host. */
  boardEditPolicy?: UnsysCanvasBoardEditPolicy | null;
  /** Camera origin on first mount. Host supplies coordinates. */
  spawnRegion?: UnsysCanvasSpawnRegion | null;
  onBoardWriteRejected?: (rejection: UnsysCanvasBoardWriteRejection) => void;
  canvasRef?: Ref<UnsysCanvasHandle | null>;
}

/**
 * Shared Learn/Verify work board. Hosts must not fork this — both surfaces
 * mount `WorkCanvas` so Commands, the board prompt, thinking overlay,
 * XAI apply, and center-on-open stay one implementation.
 */
export function ExcalidrawCanvas({
  initialSceneData,
  onCanvasChange,
  onSceneChange,
  onSubmitBoard,
  canSubmitBoard = true,
  submitLabel,
  applyElements = null,
  applyElementsNonce = null,
  applyFiles = null,
  applyRemoveElementIds = null,
  openFocusRole = null,
  scrollAppliedElements = true,
  onEvent,
  onAsk,
  runModel,
  boardId = null,
  bookmarkBoardId = null,
  askBusy = false,
  onLearnerWaitChange,
  dictateTranscript,
  dictateListening = false,
  getLiveTranscript,
  onDictateActive,
  replaceScene = null,
  replaceSceneNonce = null,
  viewModeEnabled = false,
  markMode = null,
  markQuestions,
  markListKey = null,
  sidebarStyle: sidebarStyleProp,
  style: styleProp,
  liveCanvasChrome = false,
  extraCommands = [],
  spatialFeatures = null,
  collaboration = null,
  invite = false,
  inviteHint = null,
  topRight,
  capture = null,
  teamId = null,
  boardEditPolicy = null,
  spawnRegion = null,
  onBoardWriteRejected,
  canvasRef = null,
}: ExcalidrawCanvasProps) {
  assertCanvasModel({ onAsk, runModel });
  const { t } = useI18n();
  const submitButtonLabel = submitLabel || t("whiteboard.submitBoard");
  const sidebarStyle = parseUnsysCanvasStyle(styleProp ?? sidebarStyleProp);
  const boardTheme = unsysCanvasResolvedTheme(sidebarStyle);
  const canvasChrome = unsysCanvasBoardExcalidrawChrome(sidebarStyle.canvas, boardTheme);
  const canvasChromeRef = useRef(canvasChrome);
  canvasChromeRef.current = canvasChrome;
  const liveStrokeRef = useRef(canvasChrome.currentItemStrokeColor);
  const excalidrawAPIRef = useRef<LiveExcalidrawAPI | null>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [isSubmittingBoard, setIsSubmittingBoard] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [canvasApiReady, setCanvasApiReady] = useState(false);
  const [commandText, setCommandText] = useState("");
  const contextMenuSelectedRef = useRef<UnsysCanvasElement[]>([]);

  const selectionWasActiveRef = useRef(false);
  const [askInFlight, setAskInFlight] = useState(0);
  const lastReplaceNonceRef = useRef<string | number | null>(null);
  const [canvasSelectionActive, setCanvasSelectionActive] = useState(false);
  const [, setAutoLayoutEnabled] = useState(false);
  const [laserToolActive, setLaserToolActive] = useState(false);
  const toggleLaserTool = useCallback(() => {
    setLiveActiveTool(excalidrawAPIRef.current, unsysCanvasPointerNextTool(laserToolActive));
  }, [laserToolActive]);
  const harnessSuggestion = useCanvasPolicySuggestion();
  const harnessInferences = useCanvasPolicyInferences();
  const harnessSuggestionRef = useRef(harnessSuggestion);
  const harnessInferencesRef = useRef(harnessInferences);
  harnessSuggestionRef.current = harnessSuggestion;
  harnessInferencesRef.current = harnessInferences;
  const markModeRef = useRef(markMode);
  markModeRef.current = markMode;
  const sessionBranchSlot = useCanvasBranchSlot();
  const sessionBranchRef = useRef<CanvasBranchModel | null>(null);
  sessionBranchRef.current = sessionBranchSlot?.status === "ready" ? sessionBranchSlot.model : null;
  const branchQuestions = questionsFromBranch(sessionBranchRef.current);
  const markQuestionsForBar =
    branchQuestions.length > 0 ? branchQuestions : markQuestions;
  const commandBridge = useCanvasCommandApi();
  const extraCommandsRef = useRef(extraCommands);
  extraCommandsRef.current = extraCommands;
  const stickyIdsRef = useRef<string[]>([]);
  const spatialActionRef = useRef<(id: string, rest: string) => boolean>(() => false);
  const spatialSigRef = useRef("");
  const [scopeLocked, setScopeLocked] = useState(false);
  const [regionMode, setRegionMode] = useState(false);
  const [tethersOn, setTethersOn] = useState(false);
  const [radarOn, setRadarOn] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [mathOpen, setMathOpen] = useState(false);
  const [spatialTick, setSpatialTick] = useState(0);
  const [regionBookmarks, setRegionBookmarks] = useState<UnsysCanvasRegionBookmark[]>([]);
  const [featurePrefs, setFeaturePrefs] = useState<UnsysCanvasSpatialFeatures>({});
  const [mathPrompt, setMathPrompt] = useState("");
  const [mathExpression, setMathExpression] = useState("sum(1/n, n=1..10000)");
  const [mathTranslating, setMathTranslating] = useState(false);
  const [mathError, setMathError] = useState<string | null>(null);
  const [bookmarkName, setBookmarkName] = useState("");
  const [focusPanel, setFocusPanel] = useState<"math" | "inspect" | "bookmarks" | null>(null);
  const publishSpatial = usePublishSpatialToolsApi();
  const spatialFeatureState = useMemo(
    () => resolveUnsysCanvasSpatialFeatures(spatialFeatures, featurePrefs),
    [spatialFeatures, featurePrefs],
  );
  const spatialHostLocked = useMemo(
    () => unsysCanvasSpatialHostLocked(spatialFeatures),
    [spatialFeatures],
  );
  const resolveStickySelection = useCallback((live: UnsysCanvasElement[]) => {
    if (live.length) {
      stickyIdsRef.current = live.map((el) => el.id);
      return live;
    }
    const ids = new Set(stickyIdsRef.current);
    if (!ids.size) return [];
    const all = excalidrawAPIRef.current?.getSceneElements() ?? [];
    return all.filter((el) => ids.has(el.id) && !el.isDeleted);
  }, []);
  const bookmarksListRef = useRef<import("@/lib/work-canvas/work-canvas-bookmarks").UnsysCanvasBookmark[]>([]);
  const paletteActionsRef = useRef<UnsysCanvasPaletteActions>({
    runCommand: () => {},
    askSelection: () => {},
    focusPrompt: () => {},
    startDictate: () => {},
    jumpToElements: () => {},
    jumpBookmark: () => {},
    saveBookmark: () => {},
    jumpBack: () => {},
    toggleMinimap: () => {},
    toggleCaptureLog: () => {},
  });
  const runModelRef = useRef(runModel);
  runModelRef.current = runModel;
  const hostAskRef = useRef(onAsk);
  hostAskRef.current = onAsk;
  const resolveAsk = useCallback(
    async (input: {
      prompt: string;
      selectedElements: UnsysCanvasElement[];
      scene: UnsysCanvasScene;
      kind?: UnsysCanvasAskKind;
    }) => {
      const model = runModelRef.current;
      if (model) {
        const commandId = input.kind && input.kind !== "ask" ? String(input.kind) : "ask";
        return runUnsysCanvasModelAsk(model, {
          commandId,
          scene: input.scene,
          selectedElements: input.selectedElements,
          prompt: input.prompt,
          extras: extraCommandsRef.current,
        });
      }
      const ask = hostAskRef.current;
      if (!ask) throw new Error("UnsysCanvas requires a runModel or onAsk handler; the package does not call any LLM.");
      return ask(input);
    },
    [],
  );
  const onAskRef = useRef(resolveAsk);
  const askInFlightRef = useRef(0);
  const applyingRemoteRef = useRef(false);

  const initialSceneDataRef = useRef(
    unsysCanvasWithLiveTransparentFill(
      openCanvasScene(initialSceneData, !openFocusRole, canvasChrome),
    ),
  );
  const sceneDataRef = useRef<UnsysCanvasScene | null>(initialSceneDataRef.current);
  const onSceneChangeRef = useRef(onSceneChange);
  const onCanvasChangeRef = useRef(onCanvasChange);
  onCanvasChangeRef.current = onCanvasChange;
  const onEventRef = useRef(onEvent);
  const publishSessionProof = usePublishCanvasEvents();
  const publishSessionProofRef = useRef(publishSessionProof);
  publishSessionProofRef.current = publishSessionProof;
  const captureRuntime = useWorkCanvasCapture({
    capture,
    scene: sceneDataRef.current ?? initialSceneData,
  });
  const ingestCaptureRef = useRef(captureRuntime.ingest);
  ingestCaptureRef.current = captureRuntime.ingest;
  const emitCanvasEventsRef = useRef<(powEvents: UnsysCanvasEvent[]) => void>(() => {});
  emitCanvasEventsRef.current = (powEvents) => {
    if (!powEvents.length) return;
    onEventRef.current?.(powEvents);
    publishSessionProofRef.current(powEvents);
    ingestCaptureRef.current(powEvents);
  };
  const canvasEventCollectorRef = useRef(new UnsysCanvasEventCollector({ batchMs: 32 }));
  const handleDictateActive = useCallback(
    (active: boolean) => {
      emitCanvasEventsRef.current(
        canvasEventCollectorRef.current.dictate({ phase: active ? "start" : "stop" }),
      );
      onDictateActive?.(active);
    },
    [onDictateActive],
  );
  const lastApplyNonceRef = useRef<string | number | null>(null);
  const pendingApplyRef = useRef<{
    nonce: string | number;
    elements: readonly unknown[];
    files: UnsysCanvasFiles;
    removeIds: readonly string[];
  } | null>(null);
  const exportTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const scenePersistTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isExportingRef = useRef(false);
  const lastPersistedSceneJsonRef = useRef("");
  const lastPersistedSignatureRef = useRef("");
  const lastPngExportSignatureRef = useRef("");
  const userClearedRef = useRef(false);
  const centeredOnOpenRef = useRef(false);
  const openFocusRoleRef = useRef(openFocusRole);
  openFocusRoleRef.current = openFocusRole;
  const spawnRegionRef = useRef(spawnRegion);
  spawnRegionRef.current = spawnRegion;
  const teamIdRef = useRef(teamId);
  teamIdRef.current = teamId;
  const boardEditPolicyRef = useRef(boardEditPolicy);
  boardEditPolicyRef.current = boardEditPolicy;
  const onBoardWriteRejectedRef = useRef(onBoardWriteRejected);
  onBoardWriteRejectedRef.current = onBoardWriteRejected;
  const presenceStoreRef = useRef(new UnsysCanvasPresenceStore());
  const [presenceTick, setPresenceTick] = useState(0);
  const [writeNotice, setWriteNotice] = useState<string | null>(null);
  useEffect(() => presenceStoreRef.current.subscribe(() => setPresenceTick((n) => n + 1)), []);
  useImperativeHandle(
    canvasRef,
    () => ({
      presence: {
        upsert: (cursor) => {
          presenceStoreRef.current.upsert(cursor);
        },
        travelTo: (actorId, target) => {
          presenceStoreRef.current.travelTo(actorId, target, {
            elements: excalidrawAPIRef.current?.getSceneElements() ?? [],
            focusControl: (id) => focusUnsysCanvasControl(id),
          });
        },
      },
    }),
    [canvasRef],
  );
  const scrollAppliedElementsRef = useRef(scrollAppliedElements);
  scrollAppliedElementsRef.current = scrollAppliedElements;
  const centerRafRef = useRef(0);
  const centerTriesRef = useRef(0);
  const focusHoldUntilRef = useRef(0);

  const scheduleCenterOnOpen = useCallback(() => {
    if (centeredOnOpenRef.current) return;
    centerTriesRef.current = 0;
    if (centerRafRef.current) cancelAnimationFrame(centerRafRef.current);
    const run = () => {
      centerRafRef.current = 0;
      const api = excalidrawAPIRef.current;
      if (!api) return;
      const elements = (api.getSceneElements() ?? []).filter((el) => !el.isDeleted);
      const appState = api.getAppState() ?? {};
      const width = Number(appState.width);
      const height = Number(appState.height);
      const spawn = spawnRegionRef.current;
      const viewportReady =
        Number.isFinite(width) &&
        width > 0 &&
        Number.isFinite(height) &&
        height > 0 &&
        (Boolean(spawn) || elements.length > 0);
      if (!viewportReady) {
        if (centerTriesRef.current < 24) {
          centerTriesRef.current += 1;
          centerRafRef.current = requestAnimationFrame(run);
        }
        return;
      }
      if (typeof api.refresh === "function") {
        try {
          api.refresh();
        } catch {
          /* layout may not be ready */
        }
      }
      if (spawn) {
        const camera = unsysCanvasSpawnRegionCamera(spawn, {
          width,
          height,
          zoom: { value: 1 },
        });
        if (camera) {
          const offsetLeft = Number(appState.offsetLeft) || 0;
          const offsetTop = Number(appState.offsetTop) || 0;
          try {
            commitScene(
              api,
              {
                appState: {
                  zoom: { value: 1 },
                  scrollX: camera.scrollX - offsetLeft,
                  scrollY: camera.scrollY - offsetTop,
                },
              },
              { remote: false },
            );
          } catch {
            followViewport(api, {
              x: spawn.x,
              y: spawn.y,
              width: spawn.width,
              height: spawn.height,
            });
          }
        }
        centeredOnOpenRef.current = true;
        return;
      }
      const role = openFocusRoleRef.current;
      const focused = role
        ? elements.filter((el) => el.customData?.focusRole === role)
        : [];
      if (role && !focused.length) {
        if (centerTriesRef.current < 40) {
          centerTriesRef.current += 1;
          centerRafRef.current = requestAnimationFrame(run);
        }
        return;
      }
      if (focused.length) {
        const bounds = unsysCanvasContentBounds(focused);
        const scroll = unsysCanvasCenterScroll(bounds, { width, height, zoom: { value: 1 } });
        if (scroll) {
          const offsetLeft = Number(appState.offsetLeft) || 0;
          const offsetTop = Number(appState.offsetTop) || 0;
          try {
            commitScene(
              api,
              {
                appState: {
                  zoom: { value: 1 },
                  scrollX: scroll.scrollX - offsetLeft,
                  scrollY: scroll.scrollY - offsetTop,
                },
              },
              { remote: false },
            );
          } catch {
            followViewport(api, focused);
          }
        } else {
          followViewport(api, focused);
        }
        if (!focusHoldUntilRef.current) focusHoldUntilRef.current = performance.now() + 900;
        if (performance.now() < focusHoldUntilRef.current) {
          centerRafRef.current = requestAnimationFrame(run);
          return;
        }
      } else {
        followViewport(api, elements);
      }
      centeredOnOpenRef.current = true;
    };
    centerRafRef.current = requestAnimationFrame(() => {
      centerRafRef.current = requestAnimationFrame(run);
    });
  }, []);

  const canvasHostOrigin = useCallback(() => {
    const host = canvasHostRef.current;
    if (!host) return { left: 0, top: 0, width: 0, height: 0 };
    const rect = host.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top,
      width: host.clientWidth,
      height: host.clientHeight,
    };
  }, []);

  const flushPendingApply = useCallback(() => {
    const api = excalidrawAPIRef.current;
    const pending = pendingApplyRef.current;
    if (!api) return;
    const initial = initialSceneDataRef.current;
    const live = liveSceneElements(api);
    const liveCount = live.filter((el) => !el.isDeleted).length;
    if (
      unsysCanvasShouldRestoreEmptyBoard({
        liveNonDeletedCount: liveCount,
        initialHasLive: unsysCanvasHasLiveElements(initial),
        userCleared: userClearedRef.current || live.some((el) => el.isDeleted),
      })
    ) {
      commitScene(
        api,
        { elements: initial.elements, files: initial.files },
        { applyingRemote: applyingRemoteRef },
      );
    }
    if (!pending || pending.nonce === lastApplyNonceRef.current) {
      pendingApplyRef.current = null;
      scheduleCenterOnOpen();
      return;
    }
    lastApplyNonceRef.current = pending.nonce;
    pendingApplyRef.current = null;
    const incoming = (pending.elements ?? []).filter(
      (el): el is UnsysCanvasElement => Boolean(el && typeof el === "object"),
    );
    const removeIds = new Set(pending.removeIds ?? []);
    const existing = (api.getSceneElements() ?? []).filter((el) => !el?.id || !removeIds.has(el.id));
    const existingIds = new Set(existing.map((el) => el.id));
    const toAdd = incoming.filter((el) => el && typeof el === "object" && !existingIds.has(el.id));
    const files = unsysCanvasMergeFiles(api.getFiles(), pending.files);
    const hasIncomingFiles = Object.keys(pending.files || {}).length > 0;
    if (!toAdd.length && !removeIds.size && !hasIncomingFiles) {
      scheduleCenterOnOpen();
      return;
    }
    const merged = pasteUnsysCanvasElements({
      existing,
      incoming: toAdd,
    });
    const addedIds = new Set(toAdd.map((el) => el.id).filter(Boolean));
    const added = merged.filter((el) => addedIds.has(el.id) && !el.isDeleted);
    const shouldScroll = Boolean(added.length && scrollAppliedElementsRef.current);
    commitScene(
      api,
      {
        elements: merged,
        appState: { selectedElementIds: {} },
        files,
      },
      { applyingRemote: applyingRemoteRef },
    );
    if (shouldScroll) {
      followViewport(api, added);
    } else {
      scheduleCenterOnOpen();
    }
  }, [scheduleCenterOnOpen]);

  const setExcalidrawAPI = useCallback((api: LiveExcalidrawAPI | null) => {
    excalidrawAPIRef.current = api;
    if (!api) {
      setCanvasApiReady(false);
      return;
    }
    setCanvasApiReady(true);
    flushPendingApply();
  }, [flushPendingApply]);

  const sourceSceneRef = useRef(initialSceneData);
  sourceSceneRef.current = initialSceneData;

  useEffect(() => {
    const api = excalidrawAPIRef.current;
    if (!api || !canvasApiReady) return;
    const chrome = canvasChromeRef.current;
    const source = sourceSceneRef.current?.appState as
      | {
          zenModeEnabled?: unknown;
          currentItemStrokeColor?: unknown;
          gridModeEnabled?: unknown;
        }
      | undefined;
    const patch: Record<string, unknown> = {
      viewBackgroundColor: UNSYS_CANVAS_LIVE_VIEW_BACKGROUND,
    };
    if (liveCanvasChrome || typeof source?.zenModeEnabled !== "boolean") {
      patch.zenModeEnabled = chrome.zenModeEnabled;
    }
    if (liveCanvasChrome || typeof source?.gridModeEnabled !== "boolean") {
      patch.gridModeEnabled = chrome.gridModeEnabled;
    }
    if (liveCanvasChrome || !String(source?.currentItemStrokeColor || "").trim()) {
      patch.currentItemStrokeColor = chrome.currentItemStrokeColor;
    }
    if (liveCanvasChrome) {
      const nextStroke = chrome.currentItemStrokeColor;
      const current = [...(api.getSceneElements() ?? [])];
      const restyled = unsysCanvasRestyleChromeInk(
        current,
        [liveStrokeRef.current, UNSYS_CANVAS_STROKE_COLOR],
        nextStroke,
      );
      liveStrokeRef.current = nextStroke;
      if (restyled !== current) {
        commitScene(
          api,
          { elements: restyled, appState: patch },
          { remote: false },
        );
        return;
      }
    }
    api.updateScene({ appState: patch });
  }, [
    boardId,
    canvasApiReady,
    liveCanvasChrome,
    sidebarStyle.canvas.background,
    sidebarStyle.canvas.stroke,
    sidebarStyle.canvas.zenMode,
    sidebarStyle.canvas.gridMode,
    boardTheme,
  ]);

  useEffect(() => {
    onSceneChangeRef.current = onSceneChange;
  }, [onSceneChange]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    canvasEventCollectorRef.current.reset(
      openCanvasScene(initialSceneData, false, canvasChromeRef.current),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- initialSceneData applied once per chapterKey
  }, [boardId]);

  useEffect(() => {
    onAskRef.current = resolveAsk;
  }, [resolveAsk]);

  const onLearnerWaitChangeRef = useRef(onLearnerWaitChange);
  useEffect(() => {
    onLearnerWaitChangeRef.current = onLearnerWaitChange;
  }, [onLearnerWaitChange]);

  useEffect(() => {
    onLearnerWaitChangeRef.current?.({
      canvasLoading: !canvasApiReady,
      waitingForAskReply: askInFlight > 0 || askBusy,
    });
  }, [askInFlight, canvasApiReady, askBusy]);

  useEffect(() => {
    askInFlightRef.current = askInFlight;
  }, [askInFlight]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const pending = canvasEventCollectorRef.current.flush();
      if (pending.length) emitCanvasEventsRef.current(pending);
    }, 32);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      onLearnerWaitChangeRef.current?.({
        canvasLoading: true,
        waitingForAskReply: false,
      });
    };
  }, []);

  const {
    thinkingChips,
    thinkingChipsRef,
    thinkingHostByIdRef,
    thinkingOverlayBox,
    thinkingTick,
    projectThinkingChip,
    reservedThinkingOrigins,
    upsertThinkingChip,
    removeThinkingChip,
    handleThinkingChipPointerDown,
    handleThinkingChipPointerMove,
    handleThinkingChipPointerUp,
    syncThinkingOverlay,
  } = useWorkCanvasThinking({
    apiRef: excalidrawAPIRef,
    sceneDataRef,
    canvasHostOrigin,
    askBusy,
    askInFlight,
    isLoaded,
  });

  const { latexItems, latexHostByIdRef, syncLatexOverlay, placeLatexOverlay } = useWorkCanvasLatex({
    sceneDataRef,
    canvasHostOrigin,
    apiRef: excalidrawAPIRef,
    applyingRemoteRef,
    onLatexRender: (items) => {
      emitCanvasEventsRef.current(
        canvasEventCollectorRef.current.latex({
          ids: items.map((item) => item.id),
          count: items.length,
        }),
      );
    },
  });

  const syncCanvasSelection = useCallback((appState: LiveExcalidrawAppState) => {
    const active =
      Boolean(onAskRef.current) &&
      unsysCanvasPromptMode(appState?.selectedElementIds ?? {}) === "commands";
    selectionWasActiveRef.current = active;
    setCanvasSelectionActive((prev) => (prev === active ? prev : active));
  }, []);

  const focusLatest = useWorkCanvasFocusLatest({
    apiRef: excalidrawAPIRef,
    applyingRemoteRef,
  });
  const commands = useWorkCanvasCommands({
    apiRef: excalidrawAPIRef,
    applyingRemoteRef,
    canvasEventCollectorRef,
    emitCanvasEvents: (events) => emitCanvasEventsRef.current(events),
    onAskRef,
    thinkingChipsRef,
    reservedThinkingOrigins,
    projectThinkingChip,
    upsertThinkingChip,
    removeThinkingChip,
    markModeRef,
    harnessSuggestionRef,
    harnessInferencesRef,
    sessionBranchRef,
    commandText,
    setCommandText,
    setAutoLayoutEnabled,
    setAskInFlight,
    askInFlightRef,
    extraCommands,
    onFocusLatest: () => focusLatest.toggle(),
    onCaptureLogCommand: captureRuntime.toggleLog,
    resolveSelection: resolveStickySelection,
    onSpatialCommand: (id, rest) => spatialActionRef.current(id, rest),
  });
  const {
    selectedCanvasElements,
    handleQuickAction,
    handleQuickActionRef,
    submitPrompt,
    submitCommand,
  } = commands;
  const regionBoardKey = String(bookmarkBoardId || boardId || "board");
  useEffect(() => {
    setRegionBookmarks(readUnsysCanvasRegionBookmarks(regionBoardKey));
    setFeaturePrefs(readUnsysCanvasSpatialFeaturePrefs(regionBoardKey));
  }, [regionBoardKey]);
  const commitElements = useCallback((next: UnsysCanvasScene) => {
    const api = excalidrawAPIRef.current;
    if (!api) return;
    commitScene(
      api,
      { elements: next.elements, ...(next.files ? { files: next.files } : {}) },
      { applyingRemote: applyingRemoteRef },
    );
  }, []);
  const acceptGhosts = useCallback(() => {
    const api = excalidrawAPIRef.current;
    if (!api) return;
    const next = acceptUnsysCanvasGhosts(liveWorkCanvasScene(api));
    if (next.changed) commitElements(next.scene);
  }, [commitElements]);
  const dismissGhosts = useCallback(() => {
    const api = excalidrawAPIRef.current;
    if (!api) return;
    const ids = selectedCanvasElements().map((el) => el.id);
    const next = dismissUnsysCanvasGhosts(liveWorkCanvasScene(api), ids);
    if (next.changed) commitElements(next.scene);
  }, [commitElements, selectedCanvasElements]);
  const placeMathOnCanvas = useCallback((text: string, plot?: ReturnType<typeof plotUnsysCanvasFn>) => {
    const api = excalidrawAPIRef.current;
    if (!api) return;
    const live = liveWorkCanvasScene(api);
    const origin = unsysCanvasEmptyNearbyOrigin({
      elements: live.elements,
      near: selectedCanvasElements(),
      box: { width: 260, height: 160 },
    });
    const notes = placeUnsysCanvasGhostNotes({
      scene: live,
      selected: selectedCanvasElements(),
      texts: [text],
      labels: ["Math"],
      kind: "math",
    });
    let scene = notes.scene;
    if (plot && plot.ok) {
      const poly = unsysCanvasPlotPolyline(plot, {
        x: origin.x,
        y: origin.y + 120,
      });
      const line = convertToExcalidrawElements([
        {
          type: "line",
          x: poly.x,
          y: poly.y,
          points: poly.points,
          strokeColor: "#38bdf8",
        },
      ]);
      const settled = settleUnsysCanvasIncoming(
        line,
        scene.elements.filter((el) => !el.isDeleted),
      );
      scene = { ...scene, elements: [...scene.elements, ...settled] };
    }
    commitElements(scene);
  }, [commitElements, selectedCanvasElements]);
  const translateMath = useCallback(async (raw?: string) => {
    const text = String(raw ?? mathPrompt).trim();
    if (!text) return;
    setMathPrompt(text);
    if (looksLikeUnsysCanvasMathSource(text)) {
      setMathExpression(text);
      setMathError(null);
      return;
    }
    setMathTranslating(true);
    try {
      const runner = runModelRef.current;
      const next = await resolveUnsysCanvasMathPrompt({
        text,
        runModel: runner
          ? (request) => runner({ ...request, context: { selectedElements: [], prompt: request.context.prompt } })
          : null,
      });
      setMathExpression(next.expression);
      setMathError(next.error ?? null);
    } catch (err) {
      setMathError(err instanceof Error ? err.message : "Could not translate");
    } finally {
      setMathTranslating(false);
    }
  }, [mathPrompt]);
  const runSpatialSlash = useCallback((id: string, rest = "") => {
    if (!spatialFeatureState.ghosts && (id === "accept-ghosts" || id === "dismiss-ghosts")) return false;
    if (id === "region" && spatialFeatureState.region) {
      setRegionMode((on) => !on);
      return true;
    }
    if (id === "radar" && spatialFeatureState.radar) {
      setRadarOn((on) => !on);
      return true;
    }
    if (id === "tethers" && spatialFeatureState.tethers) {
      setTethersOn((on) => !on);
      return true;
    }
    if (id === "math" && spatialFeatureState.math) {
      setFocusPanel("math");
      if (rest) void translateMath(rest);
      return true;
    }
    if (id === "inspect" && spatialFeatureState.inspect) {
      setFocusPanel("inspect");
      setInspectOpen(true);
      return true;
    }
    if (id === "bookmarks" && spatialFeatureState.bookmarks) {
      setFocusPanel("bookmarks");
      return true;
    }
    if (id === "accept-ghosts") {
      acceptGhosts();
      return true;
    }
    if (id === "dismiss-ghosts") {
      dismissGhosts();
      return true;
    }
    if (UNSYS_CANVAS_SPATIAL_TOOL_IDS.has(id)) return false;
    if (id === "unpack") {
      const api = excalidrawAPIRef.current;
      if (api) {
        const unpacked = unpackUnsysCanvasCrystallize(liveWorkCanvasScene(api), selectedCanvasElements());
        if (unpacked.changed) {
          commitElements(unpacked.scene);
          return true;
        }
      }
    }
    if (id === "distill-seed" && spatialFeatureState["distill-seed"]) {
      const md = exportUnsysCanvasRegionMarkdown(
        [...(excalidrawAPIRef.current?.getSceneElements() ?? [])],
        selectedCanvasElements().map((el) => el.id),
      );
      void navigator.clipboard?.writeText(md);
    }
    handleQuickAction(id, undefined, rest);
    return true;
  }, [
    acceptGhosts,
    commitElements,
    dismissGhosts,
    handleQuickAction,
    selectedCanvasElements,
    spatialFeatureState,
    translateMath,
  ]);
  spatialActionRef.current = runSpatialSlash;
  const mathResult = evaluateUnsysCanvasMath(mathExpression);
  const mathPlot = plotUnsysCanvasFn(mathExpression.includes("x") ? mathExpression : "sin(x)");
  const ghostCount = (excalidrawAPIRef.current?.getSceneElements() ?? []).filter(
    (el) => isUnsysCanvasGhostElement(el) && !el.isDeleted,
  ).length;
  const inspectText = formatUnsysCanvasSpatialContext(
    excalidrawAPIRef.current?.getSceneElements() ?? [],
    selectedCanvasElements().map((el) => el.id),
  );
  useEffect(() => {
    publishSpatial({
      features: spatialFeatureState,
      hostLocked: spatialHostLocked,
      setFeature: (id: UnsysCanvasSpatialFeatureId, on: boolean) => {
        if (spatialHostLocked[id]) return;
        setFeaturePrefs((prev) => {
          const next = { ...prev, [id]: on };
          writeUnsysCanvasSpatialFeaturePrefs(regionBoardKey, next);
          return next;
        });
      },
      regionMode,
      setRegionMode,
      scopeLocked,
      scopedCount: selectedCanvasElements().length,
      unlockScope: () => {
        stickyIdsRef.current = [];
        setScopeLocked(false);
      },
      ghostCount,
      acceptGhosts,
      dismissGhosts,
      radarOn,
      toggleRadar: () => setRadarOn((on) => !on),
      tethersOn,
      toggleTethers: () => setTethersOn((on) => !on),
      inspectText,
      copyInspect: () => {
        void navigator.clipboard?.writeText(inspectText);
      },
      runLens: (id, rest) => {
        runSpatialSlash(id, rest);
      },
      runSlash: (id, rest) => runSpatialSlash(id, rest ?? ""),
      selectionActive: canvasSelectionActive,
      focusPanel,
      setFocusPanel,
      math: {
        prompt: mathPrompt,
        expression: mathExpression,
        setPrompt: (value) => {
          setMathPrompt(value);
          if (looksLikeUnsysCanvasMathSource(value)) {
            setMathExpression(value);
            setMathError(null);
          }
        },
        setExpression: (value) => {
          setMathExpression(value);
          setMathError(null);
        },
        translating: mathTranslating,
        error: mathError,
        result: mathResult,
        plot: mathExpression.includes("x") ? mathPlot : null,
        translate: () => {
          void translateMath();
        },
        place: () => {
          const label = mathResult.ok ? `${mathExpression} = ${mathResult.value}` : mathExpression;
          placeMathOnCanvas(label, mathExpression.includes("x") ? mathPlot : undefined);
        },
      },
      bookmarks: {
        items: regionBookmarks,
        name: bookmarkName,
        setName: setBookmarkName,
        save: () => {
          const api = excalidrawAPIRef.current;
          const app = api?.getAppState();
          const saved = saveUnsysCanvasRegionBookmark({
            boardId: regionBoardKey,
            name: bookmarkName,
            elements: selectedCanvasElements(),
            scrollX: Number(app?.scrollX) || 0,
            scrollY: Number(app?.scrollY) || 0,
            zoom: unsysCanvasZoomValue(app),
          });
          if (saved) {
            setRegionBookmarks(readUnsysCanvasRegionBookmarks(regionBoardKey));
            setBookmarkName("");
          }
        },
        jump: (id) => {
          const item = regionBookmarks.find((row) => row.id === id);
          const api = excalidrawAPIRef.current;
          if (!item || !api) return;
          const els = (api.getSceneElements() ?? []).filter((el) => item.elementIds.includes(el.id));
          if (els.length) followViewport(api, els, { fit: "scale-down", animation: { duration: 280 } });
          stickyIdsRef.current = item.elementIds;
          setScopeLocked(true);
        },
        remove: (id) => {
          setRegionBookmarks(deleteUnsysCanvasRegionBookmark(regionBoardKey, id));
        },
      },
    });
  }, [
    acceptGhosts,
    bookmarkName,
    canvasSelectionActive,
    dismissGhosts,
    focusPanel,
    ghostCount,
    inspectText,
    mathError,
    mathExpression,
    mathPrompt,
    mathTranslating,
    placeMathOnCanvas,
    publishSpatial,
    radarOn,
    regionBookmarks,
    regionBoardKey,
    regionMode,
    runSpatialSlash,
    scopeLocked,
    selectedCanvasElements,
    spatialFeatureState,
    spatialHostLocked,
    spatialTick,
    tethersOn,
    translateMath,
  ]);
  useEffect(() => () => publishSpatial(null), [publishSpatial]);
  const bookmarks = useWorkCanvasBookmarks({
    apiRef: excalidrawAPIRef,
    applyingRemoteRef,
    canvasEventCollectorRef,
    emitCanvasEvents: (events) => emitCanvasEventsRef.current(events),
    sceneRef: sceneDataRef,
    initialSceneRef: initialSceneDataRef,
    boardId,
    bookmarkBoardId,
    disabled: viewModeEnabled,
  });
  bookmarksListRef.current = bookmarks.bookmarks;
  const [minimapEnabled, setMinimapEnabled] = useState(false);
  const toggleMinimap = useCallback(() => {
    const api = excalidrawAPIRef.current;
    const next = !minimapEnabled;
    setMinimapEnabled(next);
    if (api) {
      commitScene(api, { appState: { minimapEnabled: next } as never }, { remote: false });
    }
  }, [minimapEnabled]);
  useWorkCanvasConnect({
    hostRef: canvasHostRef,
    apiRef: excalidrawAPIRef,
    applyingRemoteRef,
    disabled: viewModeEnabled,
    onConnect: (source, target) => {
      handleQuickActionRef.current("connect", [source, target]);
    },
  });
  paletteActionsRef.current = {
    runCommand: (id) => handleQuickActionRef.current(id),
    askSelection: () => commandBridge?.prompt?.focus(),
    focusPrompt: () => commandBridge?.prompt?.focus(),
    startDictate: () => {
      commandBridge?.prompt?.focus();
      commandBridge?.prompt?.toggleMic();
    },
    jumpToElements: (ids) => {
      const api = excalidrawAPIRef.current;
      if (!api) return;
      const target = (api.getSceneElements() ?? []).filter((el) => ids.includes(el.id) && !el.isDeleted);
      followViewport(api, target, { fit: "scale-down", animation: { duration: 280 } });
    },
    jumpBookmark: (slot) => {
      bookmarks.jumpSlot(slot);
    },
    saveBookmark: (slot) => {
      if (slot) bookmarks.saveSlot(slot as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9);
      else bookmarks.saveNext();
    },
    jumpBack: () => {
      bookmarks.jumpBack();
    },
    toggleMinimap,
    toggleCaptureLog: captureRuntime.toggleLog,
  };
  const applyRemoteCollabScene = useCallback(
    (remote: { elements: UnsysCanvasElement[]; files: UnsysCanvasFiles }) => {
      const api = excalidrawAPIRef.current;
      if (!api) return;
      commitScene(
        api,
        { elements: remote.elements, files: remote.files },
        { applyingRemote: applyingRemoteRef },
      );
    },
    [],
  );
  const {
    collaborators,
    isCollaborating,
    toast,
    namePromptOpen,
    nameDraft,
    setNameDraft,
    invite: inviteToRoom,
    confirmName,
    cancelName,
    broadcastScene,
    broadcastPointer,
    canInvite,
  } = useWorkCanvasCollaboration({
    enabled: Boolean(collaboration),
    adapter: collaboration,
    getScene: () => sceneDataRef.current,
    getEditingIds: () =>
      unsysCanvasEditingElementIds(
        (excalidrawAPIRef.current?.getAppState() ?? {}) as Record<string, unknown>,
      ),
    applyRemoteScene: applyRemoteCollabScene,
  });
  const showCollaborators =
    isCollaborating || presenceStoreRef.current.collaborators().size > 0;
  useEffect(() => {
    const api = excalidrawAPIRef.current;
    if (!api) return;
    commitScene(
      api,
      {
        collaborators: mergeUnsysCanvasCollaborators(
          isCollaborating ? collaborators : null,
          presenceStoreRef.current.collaborators(),
        ),
      },
      { applyingRemote: applyingRemoteRef },
    );
  }, [canvasApiReady, collaborators, isCollaborating, presenceTick]);
  const { getTermEntries, pullOutTerm, detachCopiedPieces } = useWorkCanvasFragments({
    hostRef: canvasHostRef,
    apiRef: excalidrawAPIRef,
    isLoaded,
    disabled: viewModeEnabled,
    onExtract: (event) => {
      emitCanvasEventsRef.current(canvasEventCollectorRef.current.fragment(event));
    },
  });
  const { onLaserPointerUpdate } = useWorkCanvasLaser({
    apiRef: excalidrawAPIRef,
    handleQuickActionRef,
    onLaserGesture: (payload) => {
      emitCanvasEventsRef.current(canvasEventCollectorRef.current.laser(payload));
    },
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const key = String(event.key || "").toLowerCase();
      if (shouldHandleCaptureLogShortcut(event, target)) {
        event.preventDefault();
        event.stopPropagation();
        captureRuntime.toggleLog();
        return;
      }
      const isModK =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        (key === "k" || event.code === "KeyK");
      if (isModK) {
        event.preventDefault();
        event.stopPropagation();
        const api = excalidrawAPIRef.current;
        const open = api?.getAppState?.()?.openDialog;
        const next =
          open && typeof open === "object" && (open as { name?: string }).name === "commandPalette"
            ? null
            : { name: "commandPalette" };
        api?.updateScene({ appState: { openDialog: next } as never });
        return;
      }
      const typingInField =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        Boolean(target?.isContentEditable);
      if (
        !typingInField &&
        key === "escape" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        const open = excalidrawAPIRef.current?.getAppState?.()?.openDialog;
        const paletteOpen =
          open && typeof open === "object" && (open as { name?: string }).name === "commandPalette";
        if (!paletteOpen && focusLatest.enabled) {
          event.preventDefault();
          event.stopPropagation();
          focusLatest.turnOff();
          return;
        }
      }
      if (!typingInField && key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        commandBridge?.prompt?.focus();
        return;
      }
      if (
        !typingInField &&
        key === "escape" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        (inspectOpen || mathOpen || regionMode || radarOn || focusPanel)
      ) {
        event.preventDefault();
        setInspectOpen(false);
        setMathOpen(false);
        setRegionMode(false);
        setRadarOn(false);
        setFocusPanel(null);
        return;
      }
      if (!typingInField && event.altKey && event.shiftKey && (key === "l" || event.code === "KeyL")) {
        event.preventDefault();
        if (spatialFeatureState.region) setRegionMode((on) => !on);
        return;
      }
      if (!typingInField && event.altKey && event.key === "Enter") {
        event.preventDefault();
        const api = excalidrawAPIRef.current;
        if (api) {
          const next = acceptUnsysCanvasGhosts(liveWorkCanvasScene(api));
          if (next.changed) commitElements(next.scene);
        }
        return;
      }
      if (!typingInField && event.altKey && key === "backspace") {
        event.preventDefault();
        const api = excalidrawAPIRef.current;
        if (api) {
          const next = dismissUnsysCanvasGhosts(liveWorkCanvasScene(api), selectedCanvasElements().map((el) => el.id));
          if (next.changed) commitElements(next.scene);
        }
        return;
      }
      if (!typingInField && event.altKey && !event.shiftKey && (event.code === "KeyT" || key === "t")) {
        event.preventDefault();
        if (spatialFeatureState.tethers) setTethersOn((on) => !on);
        return;
      }
      if (!typingInField && event.altKey && !event.shiftKey && (event.code === "KeyE" || key === "e")) {
        event.preventDefault();
        if (spatialFeatureState.radar) setRadarOn((on) => !on);
        return;
      }
      if (!typingInField && event.altKey && !event.shiftKey && (event.code === "KeyQ" || key === "q")) {
        event.preventDefault();
        if (spatialFeatureState.math) setFocusPanel((panel) => (panel === "math" ? null : "math"));
        return;
      }
      if (!typingInField && event.altKey && !event.shiftKey && (event.code === "KeyI" || key === "i")) {
        event.preventDefault();
        if (spatialFeatureState.inspect) setFocusPanel((panel) => (panel === "inspect" ? null : "inspect"));
        return;
      }
      if (!typingInField && event.altKey && event.shiftKey && (event.code === "KeyF" || key === "f")) {
        event.preventDefault();
        handleQuickActionRef.current("fork-ghosts");
        return;
      }
      const letter = unsysCanvasCommandShortcutKeyFromEvent(event);
      if (letter === "m") {
        event.preventDefault();
        commandBridge?.prompt?.toggleMic();
        return;
      }
      if (typingInField) return;
      const history = (event.metaKey || event.ctrlKey) && key === "z";
      if (history) {
        const kind = event.shiftKey ? "redo" : "undo";
        emitCanvasEventsRef.current(canvasEventCollectorRef.current.history(kind, { key }));
      }
      if (letter) {
        const command = unsysCanvasCommandByShortcut(letter, markModeRef.current, extraCommands);
        if (command) {
          event.preventDefault();
          handleQuickActionRef.current(command.id);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [
    captureRuntime.toggleLog,
    commandBridge,
    extraCommands,
    focusLatest.enabled,
    focusLatest.turnOff,
    handleQuickActionRef,
    inspectOpen,
    mathOpen,
    regionMode,
    radarOn,
    commitElements,
    selectedCanvasElements,
  ]);

  // Registry commands live in Excalidraw's own right-click menu.
  const viewModeEnabledRef = useRef(viewModeEnabled);
  viewModeEnabledRef.current = viewModeEnabled;
  const extraCommandsForMenuRef = useRef(extraCommands);
  extraCommandsForMenuRef.current = extraCommands;
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || !isLoaded) return;
    return installUnsysCanvasContextMenu({
      host,
      getEntries: () => unsysCanvasContextMenuEntries(extraCommandsForMenuRef.current),
      canRun: () => {
        if (!onAskRef.current || viewModeEnabledRef.current) return false;
        const selected = selectedCanvasElements();
        contextMenuSelectedRef.current = selected;
        return selected.length > 0;
      },
      onRun: (id) => {
        const selected = contextMenuSelectedRef.current;
        handleQuickActionRef.current(id, selected.length ? selected : undefined);
      },
      closeMenu: () => {
        excalidrawAPIRef.current?.updateScene({ appState: { contextMenu: null } as never });
      },
      getTermEntries,
      onTerm: pullOutTerm,
    });
  }, [getTermEntries, handleQuickActionRef, isLoaded, pullOutTerm, selectedCanvasElements]);

  useEffect(() => {
    if (applyElementsNonce == null || applyElementsNonce === lastApplyNonceRef.current) return;
    pendingApplyRef.current = {
      nonce: applyElementsNonce,
      elements: applyElements ?? [],
      files: applyFiles ?? {},
      removeIds: applyRemoveElementIds ?? [],
    };
    flushPendingApply();
  }, [applyElements, applyElementsNonce, applyFiles, applyRemoveElementIds, isLoaded, flushPendingApply]);

  useEffect(() => {
    if (replaceSceneNonce == null || replaceSceneNonce === lastReplaceNonceRef.current) {
      return;
    }
    lastReplaceNonceRef.current = replaceSceneNonce;
    const api = excalidrawAPIRef.current;
    if (!api) return;
    const turnId = `timer-reset-${String(replaceSceneNonce)}`;
    const liveElements = [...(api.getSceneElements() ?? [])];
    const origin = unsysCanvasEmptyNearbyOriginWithReserved({
      elements: liveElements,
      reserved: reservedThinkingOrigins(),
      box: unsysCanvasThinkingOverlayStyle(),
    });
    const liveAppState = api.getAppState() ?? {};
    upsertThinkingChip(projectThinkingChip(turnId, origin, liveAppState));
    const timer = window.setTimeout(() => {
      const next = sanitizeSceneData(replaceScene ?? { elements: [], appState: {}, files: {} }, {
        chrome: canvasChromeRef.current,
      });
      commitScene(
        api,
        { elements: next.elements, appState: next.appState },
        { applyingRemote: applyingRemoteRef },
      );
      canvasEventCollectorRef.current.syncWithoutEmit({
        elements: next.elements,
        appState: api.getAppState() ?? next.appState,
        files: api.getFiles() ?? next.files,
      });
      onSceneChangeRef.current?.(next);
      removeThinkingChip(turnId);
    }, UNSYS_CANVAS_TIMER_RESET_LOADING_MS);
    return () => {
      window.clearTimeout(timer);
      removeThinkingChip(turnId);
    };
  }, [
    projectThinkingChip,
    removeThinkingChip,
    replaceScene,
    replaceSceneNonce,
    reservedThinkingOrigins,
    upsertThinkingChip,
  ]);

  useEffect(() => {
    const next = unsysCanvasWithLiveTransparentFill(
      openCanvasScene(initialSceneData, true, canvasChromeRef.current),
    );
    initialSceneDataRef.current = next;
    if (unsysCanvasHasLiveElements(initialSceneData)) {
      userClearedRef.current = false;
      flushPendingApply();
    }
    // boardId remounts the scene. Parent identity churn (pan/speech) must not.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- initialSceneData applied once when api ready
  }, [boardId, flushPendingApply]);

  const exportToPNG = useCallback(async (): Promise<string | null> => {
    const api = excalidrawAPIRef.current;
    if (!api) return null;
    try {
      const elements = [...(api.getSceneElements() ?? [])];
      if (!elements.length) return null;
      return await exportWorkCanvasPngDataUrl({
        elements,
        appState: {
          ...api.getAppState(),
          viewBackgroundColor: canvasChromeRef.current.viewBackgroundColor,
        },
        files: { ...api.getFiles() },
        theme: boardTheme,
      });
    } catch (err) {
      console.error("[ExcalidrawCanvas] PNG export failed:", err);
      return null;
    }
  }, [boardTheme]);

  const debouncedExportPNG = useCallback(() => {
    if (!onCanvasChangeRef.current) return;
    if (exportTimeoutRef.current) {
      clearTimeout(exportTimeoutRef.current);
    }
    exportTimeoutRef.current = setTimeout(async () => {
      if (isExportingRef.current) return;
      isExportingRef.current = true;
      try {
        const dataUrl = await exportToPNG();
        if (dataUrl) {
          onCanvasChangeRef.current?.(dataUrl);
        }
      } finally {
        isExportingRef.current = false;
      }
    }, 500);
  }, [exportToPNG]);

  const handleChange = useCallback(
    (
      elements: readonly UnsysCanvasElement[],
      appState: LiveExcalidrawAppState,
      files: UnsysCanvasFiles,
    ) => {
      const previous = sceneDataRef.current;
      const sceneData = bookmarks.ensureOnScene(
        sanitizeSceneData(
          { elements: [...elements], appState, files },
          { chrome: canvasChromeRef.current },
        ),
      );
      sceneData.elements = focusLatest.stripForPersist(sceneData.elements);
      if (typeof appState.minimapEnabled === "boolean") {
        setMinimapEnabled((prev) => (prev === appState.minimapEnabled ? prev : Boolean(appState.minimapEnabled)));
      }
      bookmarks.syncFromScene(sceneData);
      const prevLive = unsysCanvasHasLiveElements(previous);
      const nextLive = unsysCanvasHasLiveElements(sceneData);
      const deletedSnapshot = (sceneData.elements ?? []).some((el) => el.isDeleted);
      if (!applyingRemoteRef.current && prevLive && !nextLive && deletedSnapshot) {
        userClearedRef.current = true;
        initialSceneDataRef.current = sceneData;
      } else if (nextLive) {
        userClearedRef.current = false;
      }
      sceneDataRef.current = sceneData ?? null;
      let remoteWrite = applyingRemoteRef.current;
      if (!remoteWrite) {
        const acked = acknowledgeUnsysCanvasXaiNotes(
          sceneData.elements,
          appState?.selectedElementIds ?? {},
        );
        if (acked.changed) {
          commitScene(
            excalidrawAPIRef.current,
            { elements: acked.elements },
            { applyingRemote: applyingRemoteRef },
          );
          sceneData.elements = acked.elements;
          sceneDataRef.current = sceneData;
          remoteWrite = true;
        }
      }
      if (!remoteWrite) {
        const promoted = promoteUnsysCanvasGhostsOnEdit(previous, sceneData);
        if (promoted.changed) {
          commitScene(
            excalidrawAPIRef.current,
            { elements: promoted.scene.elements },
            { applyingRemote: applyingRemoteRef },
          );
          sceneData.elements = promoted.scene.elements;
          sceneDataRef.current = sceneData;
          remoteWrite = true;
        }
      }
      const selectedIds = Object.keys(appState?.selectedElementIds ?? {}).filter(
        (id) => Boolean((appState?.selectedElementIds as Record<string, boolean> | undefined)?.[id]),
      );
      if (selectedIds.length) {
        stickyIdsRef.current = selectedIds;
        setScopeLocked((prev) => prev || true);
      }
      const zoom = unsysCanvasZoomValue(appState);
      const spatialSig = [
        stickyIdsRef.current.join(","),
        selectedIds.join(","),
        String(appState?.scrollX ?? 0),
        String(appState?.scrollY ?? 0),
        String(zoom),
        String((sceneData.elements ?? []).length),
      ].join("|");
      if (spatialSig !== spatialSigRef.current) {
        spatialSigRef.current = spatialSig;
        setSpatialTick((n) => n + 1);
      }
      if (!remoteWrite && appState?.cursorButton !== "down") {
        // Alt-drag copy of a reply piece: take the copy out of the reply group.
        detachCopiedPieces(sceneData.elements, (next) => {
          commitScene(
            excalidrawAPIRef.current,
            { elements: next },
            { applyingRemote: applyingRemoteRef },
          );
          sceneData.elements = next;
          sceneDataRef.current = sceneData;
        });
      }
      if (!remoteWrite) {
        const applied = applyUnsysCanvasBoardWrites({
          previous: previous?.elements ?? [],
          next: sceneData.elements,
          teamId: teamIdRef.current,
          policy: boardEditPolicyRef.current,
        });
        if (applied.stamped || applied.rejection) {
          sceneData.elements = applied.elements;
          sceneDataRef.current = sceneData;
          commitScene(
            excalidrawAPIRef.current,
            { elements: applied.elements },
            { applyingRemote: applyingRemoteRef },
          );
        }
        if (applied.rejection) {
          remoteWrite = true;
          onBoardWriteRejectedRef.current?.(applied.rejection);
          setWriteNotice(UNSYS_CANVAS_NOT_OWNER);
          window.setTimeout(() => {
            setWriteNotice((current) => (current === UNSYS_CANVAS_NOT_OWNER ? null : current));
          }, 2200);
        }
      }
      if (remoteWrite) {
        canvasEventCollectorRef.current.syncWithoutEmit(sceneData);
      } else {
        const powEvents = canvasEventCollectorRef.current.observeScene(sceneData, {
          gestureBusy: unsysCanvasGestureBusy(appState),
        });
        emitCanvasEventsRef.current(powEvents);
        broadcastScene(sceneData);
      }
      if (scenePersistTimeoutRef.current) clearTimeout(scenePersistTimeoutRef.current);
      scenePersistTimeoutRef.current = setTimeout(() => {
        if (!sceneData) return;
        const persistSig = unsysCanvasPersistSignature(sceneData);
        if (persistSig === lastPersistedSignatureRef.current) return;
        lastPersistedSignatureRef.current = persistSig;
        const json = JSON.stringify(sceneData);
        if (json === lastPersistedSceneJsonRef.current) return;
        lastPersistedSceneJsonRef.current = json;
        onSceneChangeRef.current?.(sceneData);
      }, 250);
      const exportSig = unsysCanvasLiveVersionSignature(sceneData.elements);
      if (exportSig !== lastPngExportSignatureRef.current) {
        lastPngExportSignatureRef.current = exportSig;
        debouncedExportPNG();
      }
      syncCanvasSelection(appState);
      syncThinkingOverlay(appState);
      syncLatexOverlay(appState);
      focusLatest.syncFromScene(elements);
      const laserOn = unsysCanvasPointerToolActive(appState.activeTool);
      setLaserToolActive((prev) => (prev === laserOn ? prev : laserOn));
    },
    [
      bookmarks.ensureOnScene,
      bookmarks.syncFromScene,
      broadcastScene,
      debouncedExportPNG,
      detachCopiedPieces,
      focusLatest.stripForPersist,
      focusLatest.syncFromScene,
      syncCanvasSelection,
      syncLatexOverlay,
      syncThinkingOverlay,
    ],
  );

  const handlePointerUpdate = useCallback(
    (payload: {
      pointer: { x: number; y: number; tool: "pointer" | "laser" };
      button: "up" | "down";
    }) => {
      onLaserPointerUpdate(payload);
      broadcastPointer({
        pointer: payload.pointer,
        button: payload.button,
        selectedElementIds: excalidrawAPIRef.current?.getAppState?.()?.selectedElementIds,
      });
      const api = excalidrawAPIRef.current;
      if (payload.button === "down" && api) {
        syncCanvasSelection(api.getAppState?.() ?? {});
        canvasEventCollectorRef.current.markGestureBusy(true);
      } else if (payload.button === "up") {
        const scene = sanitizeSceneData(
          {
            elements: [...(api?.getSceneElements() ?? [])],
            appState: api?.getAppState() ?? {},
            files: api?.getFiles() ?? {},
          },
          { chrome: canvasChromeRef.current },
        );
        const powEvents = canvasEventCollectorRef.current.observeScene(scene, {
          gestureBusy: false,
        });
        emitCanvasEventsRef.current(powEvents);
      }
    },
    [broadcastPointer, onLaserPointerUpdate, syncCanvasSelection],
  );

  const handleSubmitBoard = useCallback(async () => {
    if (!onSubmitBoard || isSubmittingBoard || !canSubmitBoard) return;
    setIsSubmittingBoard(true);
    try {
      let dataUrl: string | null = null;
      if (onCanvasChange) {
        dataUrl = await exportToPNG();
        if (dataUrl) {
          onCanvasChange(dataUrl);
        }
      }
      await onSubmitBoard(dataUrl);
    } finally {
      setIsSubmittingBoard(false);
    }
  }, [onSubmitBoard, isSubmittingBoard, canSubmitBoard, onCanvasChange, exportToPNG]);

  useEffect(() => {
    return () => {
      if (exportTimeoutRef.current) {
        clearTimeout(exportTimeoutRef.current);
      }
      if (scenePersistTimeoutRef.current) {
        clearTimeout(scenePersistTimeoutRef.current);
      }
      if (centerRafRef.current) {
        cancelAnimationFrame(centerRafRef.current);
        centerRafRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    const refreshSurface = () => {
      const api = excalidrawAPIRef.current;
      if (api && typeof api.refresh === "function") {
        api.refresh();
      }
      if (!centeredOnOpenRef.current) {
        scheduleCenterOnOpen();
      }
      if (api) {
        const appState = api.getAppState() ?? {};
        syncCanvasSelection(appState);
        syncThinkingOverlay(appState);
        syncLatexOverlay(appState);
      }
    };
    const unbind = bindUnsysCanvasSurfaceEditorEvents(host, refreshSurface);
    const unbindZoom = bindUnsysCanvasSurfaceWheelZoom(host, (input) => {
      const api = excalidrawAPIRef.current;
      if (!api) return;
      const appState = api.getAppState() ?? {};
      const next = unsysCanvasZoomAtPoint({
        zoom: unsysCanvasZoomValue(appState),
        scrollX: Number(appState.scrollX) || 0,
        scrollY: Number(appState.scrollY) || 0,
        offsetLeft: Number(appState.offsetLeft) || 0,
        offsetTop: Number(appState.offsetTop) || 0,
        viewportX: input.clientX,
        viewportY: input.clientY,
        deltaY: input.deltaY,
      });
      try {
        commitScene(
          api,
          {
            appState: {
              zoom: { value: next.zoom },
              scrollX: next.scrollX,
              scrollY: next.scrollY,
            },
          },
          { remote: false },
        );
      } catch (err) {
        console.error("[ExcalidrawCanvas] zoom failed:", err);
      }
    });
    refreshSurface();
    return () => {
      unbind();
      unbindZoom();
    };
  }, [isLoaded, scheduleCenterOnOpen, syncCanvasSelection, syncLatexOverlay, syncThinkingOverlay]);

  if (
    !excalidrawAPIRef.current &&
    unsysCanvasHasLiveElements(initialSceneData)
  ) {
    initialSceneDataRef.current = unsysCanvasWithLiveTransparentFill(
      openCanvasScene(
        initialSceneData,
        !openFocusRole,
        canvasChromeRef.current,
      ),
    );
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-none"
      style={{ backgroundColor: sidebarStyle.canvas.background }}
    >
      {onSubmitBoard ? (
        <CanvasSubmitBar
          t={t}
          handleSubmitBoard={handleSubmitBoard}
          isSubmittingBoard={isSubmittingBoard}
          canSubmitBoard={canSubmitBoard}
          submitButtonLabel={submitButtonLabel}
        />
      ) : null}

      <div
        ref={canvasHostRef}
        className="relative min-h-0 flex-1"
        data-unsys-canvas-host
        data-unsys-canvas-theme={boardTheme}
        data-unsys-canvas-minimap={minimapEnabled ? "true" : undefined}
        data-unsys-canvas-focus-latest={focusLatest.enabled ? "true" : undefined}
        style={{ backgroundColor: sidebarStyle.canvas.background }}
      >
        {isLoaded && (
          <UnsysExcalidrawErrorBoundary>
            <UnsysExcalidrawMount
              onApi={setExcalidrawAPI}
              onChange={handleChange}
              onPointerUpdate={handlePointerUpdate}
              initialData={initialSceneDataRef.current}
              theme={boardTheme}
              viewModeEnabled={viewModeEnabled}
              isCollaborating={showCollaborators}
              extrasRef={extraCommandsRef}
              bookmarksRef={bookmarksListRef}
              paletteActionsRef={paletteActionsRef}
            />
          </UnsysExcalidrawErrorBoundary>
        )}
        {topRight ? (
          <div data-unsys-canvas-top-right className={CANVAS_INVITE_FLOATING_CLASS}>
            {topRight({ invite: inviteToRoom, canInvite, inviteHint })}
          </div>
        ) : invite ? (
          <CanvasInviteButton
            disabled={!canInvite}
            hint={inviteHint}
            onClick={inviteToRoom}
          />
        ) : null}
        <CanvasCollabToast message={toast} />
        <CanvasCollabToast message={writeNotice} />
        {namePromptOpen ? (
          <CanvasCollabNamePrompt
            value={nameDraft}
            onChange={setNameDraft}
            onSubmit={confirmName}
            onCancel={cancelName}
          />
        ) : null}
        <UnsysLaserToolbarSlot
          hostRef={canvasHostRef}
          apiRef={excalidrawAPIRef}
          active={laserToolActive}
          onToggle={toggleLaserTool}
        />
        <WorkCanvasMinimapChrome
          hostRef={canvasHostRef}
          apiRef={excalidrawAPIRef}
          enabled={minimapEnabled}
          bookmarks={bookmarks.bookmarks}
          onJump={(slot) => bookmarks.jumpSlot(slot)}
        />
        <UnsysCanvasCaptureLogPanel
          open={captureRuntime.logOpen}
          onClose={() => captureRuntime.setLogOpen(false)}
          recorder={captureRuntime.recorder}
          onOpenSettings={captureRuntime.onOpenSettings}
        />
        <WorkCanvasLatexLayer
          items={
            focusLatest.enabled
              ? latexItems.filter((item) => focusLatest.focusedIds.includes(item.id))
              : latexItems
          }
          hostByIdRef={latexHostByIdRef}
          hostRef={canvasHostRef}
          boardReady={isLoaded}
          onNodesReady={placeLatexOverlay}
        />
        <CanvasThinkingChips
          thinkingChips={thinkingChips}
          thinkingHostByIdRef={thinkingHostByIdRef}
          thinkingOverlayBox={thinkingOverlayBox}
          thinkingTick={thinkingTick}
          onChipPointerDown={handleThinkingChipPointerDown}
          onChipPointerMove={handleThinkingChipPointerMove}
          onChipPointerUp={handleThinkingChipPointerUp}
        />
        <WorkCanvasFocusLatestChip enabled={focusLatest.enabled} onDismiss={focusLatest.turnOff} />
        <WorkCanvasFocusLatestHint message={focusLatest.hint} />
        {isLoaded && spatialTick >= 0 ? (
          <WorkCanvasSpatialChrome
            host={canvasHostRef.current}
            appState={(excalidrawAPIRef.current?.getAppState() ?? null) as never}
            allElements={[...(excalidrawAPIRef.current?.getSceneElements() ?? [])]}
            regionMode={regionMode && spatialFeatureState.region}
            onRegionMode={setRegionMode}
            onRegionSelect={(els) => {
              stickyIdsRef.current = els.map((el) => el.id);
              setScopeLocked(true);
              const api = excalidrawAPIRef.current;
              if (api) {
                commitScene(api, {
                  appState: {
                    selectedElementIds: Object.fromEntries(els.map((el) => [el.id, true])),
                  },
                });
              }
            }}
            tethersOn={tethersOn && spatialFeatureState.tethers}
            tethers={
              tethersOn && spatialFeatureState.tethers
                ? unsysCanvasSemanticTethers(
                    excalidrawAPIRef.current?.getSceneElements() ?? [],
                    selectedCanvasElements()[0]?.id,
                  )
                : []
            }
            radarOn={radarOn && spatialFeatureState.radar}
            pins={radarOn && spatialFeatureState.radar ? unsysCanvasTensionPins(excalidrawAPIRef.current?.getSceneElements() ?? []) : []}
            onPin={(pin) => {
              const api = excalidrawAPIRef.current;
              if (!api) return;
              const live = liveWorkCanvasScene(api);
              const target = live.elements.find((el) => el.id === pin.elementId);
              const next = placeUnsysCanvasGhostTurn({
                scene: live,
                selected: target ? [target] : selectedCanvasElements(),
                text: pin.probe,
                kind: "tension-probe",
              });
              commitElements(next.scene);
            }}
          />
        ) : null}
        <CanvasPromptBar
          askInFlight={askInFlight}
          canvasSelectionActive={canvasSelectionActive}
          submitCommand={submitCommand}
          commandText={commandText}
          setCommandText={setCommandText}
          handleQuickAction={handleQuickAction}
          dictateTranscript={dictateTranscript}
          dictateListening={dictateListening}
          getLiveTranscript={getLiveTranscript}
          viewModeEnabled={viewModeEnabled}
          pointerActive={laserToolActive}
          onTogglePointer={toggleLaserTool}
          onDictateActive={handleDictateActive}
          onSubmitPrompt={submitPrompt}
          markMode={markMode}
          markQuestions={markQuestionsForBar}
          markListKey={markListKey}
          selectedElements={selectedCanvasElements()}
          selectedMarkTexts={selectedCanvasElements()
            .map((element) => element.text || "")
            .filter((text) => text.trim())}
          markSpeech={dictateTranscript || ""}
          mapEnabled={minimapEnabled}
          onToggleMap={toggleMinimap}
          focusLatestEnabled={focusLatest.enabled}
          onToggleFocusLatest={focusLatest.toggle}
          bookmarks={bookmarks.bookmarks}
          canGoBack={Boolean(bookmarks.bookmarksState.lastView)}
          onSaveNextBookmark={(name) => bookmarks.saveNext(name)}
          onJumpBookmark={(slot) => bookmarks.jumpSlot(slot)}
          onRenameBookmark={(slot, name) => bookmarks.renameSlot(slot, name)}
          onDeleteBookmark={(slot) => bookmarks.deleteSlot(slot)}
          onBackBookmark={() => bookmarks.jumpBack()}
        />
      </div>
    </div>
  );
}

/**
 * Learn/Verify work board — same component, same features. Required props
 * keep Commands, the board prompt, Ask thinking, and XAI apply on.
 */
export type WorkCanvasProps = ExcalidrawCanvasProps & {
  boardId: string;
  onSceneChange: NonNullable<ExcalidrawCanvasProps["onSceneChange"]>;
};

export function WorkCanvas(props: WorkCanvasProps) {
  return <ExcalidrawCanvas {...props} />;
}
