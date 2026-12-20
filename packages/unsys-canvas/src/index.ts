export {
  UnsysCanvas,
  type UnsysCanvasProps,
  type UnsysCanvasSlots,
  type UnsysCanvasAskInput,
  type UnsysCanvasAskResult,
} from "@/UnsysCanvas";
export { CommandMark } from "@/components/excalidraw-canvas/command-plate";
export {
  UNSYS_CANVAS_COMMAND_STRIPE_CLASS,
  UNSYS_CANVAS_COMMAND_STRIPE_MARK_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";
export { CanvasRailToggle } from "@/components/session-view/rail-toggle";
export {
  CanvasInviteButton,
  type UnsysCanvasTopRightContext,
} from "@/components/collaboration/canvas-collab-chrome";
export { CanvasCommandRail } from "@/components/session-view/session-guide-panel";
export { CanvasTopicCard } from "@/components/session-view/session-topic-card";
export { WorkCanvas, ExcalidrawCanvas } from "@/components/ExcalidrawCanvas";
export { UnsysCanvasThinkingModePicker } from "@/components/thinking-mode/thinking-mode-picker";
export { UnsysCanvasThinkingModeBadge } from "@/components/thinking-mode/thinking-mode-badge";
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
  readUnsysCanvasThinkingMode,
  writeUnsysCanvasThinkingMode,
  type UnsysCanvasThinkingModeId,
  type UnsysCanvasThinkingModeDefinition,
  type UnsysCanvasThinkingModeProps,
  type UnsysCanvasThinkingModeOverlays,
} from "@/lib/thinking-mode";

export * from "@/core";
export type { UnsysCanvasCollaborationAdapter, UnsysCanvasCollaborationTransport } from "@/lib/collaboration";
export type { UnsysCanvasCaptureProps } from "@/lib/capture/capture-config";
