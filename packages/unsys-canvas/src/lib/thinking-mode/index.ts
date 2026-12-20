export {
  UNSYS_CANVAS_THINKING_MODE_IDS,
  UNSYS_CANVAS_DEFAULT_THINKING_MODE,
  UNSYS_CANVAS_THINKING_MODE_STORAGE_KEY,
  UNSYS_CANVAS_THINKING_MODE_CATALOG,
  isUnsysCanvasThinkingModeId,
  unsysCanvasThinkingModeDefinition,
  resolveUnsysCanvasThinkingModes,
  unsysCanvasThinkingModeSwitcherVisible,
  unsysCanvasThinkingModeOverlays,
  clampUnsysCanvasThinkingMode,
  nextUnsysCanvasThinkingMode,
  type UnsysCanvasThinkingModeId,
  type UnsysCanvasThinkingModeDefinition,
  type UnsysCanvasThinkingModeProps,
  type UnsysCanvasThinkingModeOverlays,
} from "@/lib/thinking-mode/types";

export {
  readUnsysCanvasThinkingMode,
  writeUnsysCanvasThinkingMode,
} from "@/lib/thinking-mode/persist";

export {
  UNSYS_CANVAS_FRONTIER_HOT_MIN,
  UNSYS_CANVAS_FRONTIER_HOT_MAX,
  UNSYS_CANVAS_FRONTIER_WAKE_OPACITY,
  UNSYS_CANVAS_FRONTIER_PAUSE_MS,
  UNSYS_CANVAS_FRONTIER_PROJECT_LABEL,
  UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_LABEL,
  UNSYS_CANVAS_FRONTIER_WAKE_TOGGLE_OFF_LABEL,
  UNSYS_CANVAS_FRONTIER_CUSTOM_DATA_KEY,
  unsysCanvasFrontierHotIds,
  unsysCanvasFrontierAdvanceHot,
  unsysCanvasFrontierWakeIds,
  unsysCanvasCompressFrontierPrior,
  unsysCanvasFrontierBounds,
  unsysCanvasFrontierAheadOrigin,
  unsysCanvasCaptureFrontierOpacities,
  unsysCanvasApplyFrontierWakeView,
  unsysCanvasRestoreFrontierWakeView,
  unsysCanvasFrontierWakeNeedsApply,
  parseUnsysCanvasFrontierVectors,
  unsysCanvasFrontierHit,
  type UnsysCanvasFrontierVectorKind,
  type UnsysCanvasFrontierVector,
  type UnsysCanvasFrontierPrior,
} from "@/lib/thinking-mode/frontier";

export {
  unsysCanvasEvalProbeExpression,
  unsysCanvasProbeFreeNames,
  unsysCanvasProbeDefaultSlider,
  unsysCanvasSampleProbeCurve,
  unsysCanvasTranslateProbePrompt,
  parseUnsysCanvasProbeSpec,
  unsysCanvasProbeParams,
  unsysCanvasFormatProbeValue,
  type UnsysCanvasProbeSlider,
  type UnsysCanvasProbeKind,
  type UnsysCanvasProbeSpec,
  type UnsysCanvasProbeEvalResult,
  type UnsysCanvasProbeSample,
} from "@/lib/thinking-mode/probe-math";

export {
  UNSYS_CANVAS_SURPRISE_MARGIN_MAX,
  UNSYS_CANVAS_SURPRISE_PULL_LABEL,
  UNSYS_CANVAS_SURPRISE_REFRESH_LABEL,
  UNSYS_CANVAS_SURPRISE_PAUSE_MS,
  UNSYS_CANVAS_SURPRISE_SIGNAL_LABEL,
  parseUnsysCanvasSurpriseSignals,
  type UnsysCanvasSurpriseSignalKind,
  type UnsysCanvasSurpriseSignal,
} from "@/lib/thinking-mode/surprise-margin";

export {
  UNSYS_CANVAS_THINKING_MODEL_COMMAND_IDS,
  unsysCanvasThinkingModeSystemPrompt,
  unsysCanvasThinkingModeUserBuilder,
  unsysCanvasThinkingModeMaxTokens,
  type UnsysCanvasThinkingModelCommandId,
} from "@/lib/thinking-mode/prompts";
