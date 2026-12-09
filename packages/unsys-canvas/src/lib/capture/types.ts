import type { UnsysCanvasEvent, UnsysCanvasEventType } from "@/lib/events";

export const UNSYS_CANVAS_CAPTURE_FORMAT_VERSION = 1;
export const UNSYS_CANVAS_CAPTURE_GENESIS_HASH = "0".repeat(64);
export const UNSYS_CANVAS_CAPTURE_IDLE_MS = 3000;
export const UNSYS_CANVAS_CAPTURE_TEXT_THROTTLE_MS = 500;
export const UNSYS_CANVAS_CAPTURE_TAIL_CAP = 250;
export const UNSYS_CANVAS_CAPTURE_LOG_SHORTCUT = "Cmd+Shift+D / Ctrl+Shift+D";
export const UNSYS_CANVAS_CAPTURE_LOG_LABEL = "Show capture log";
export const UNSYS_CANVAS_CAPTURE_LOG_SLASH = "log";
export const UNSYS_CANVAS_CAPTURE_DOCS_URL =
  "https://github.com/dncolomer/unsys-canvas/blob/main/docs/data-capture.md";

export type UnsysCanvasCaptureSchemaMode = "none" | "catalog" | "custom";

export type UnsysCanvasCaptureFieldKind = "text" | "select" | "tags";

export type UnsysCanvasCaptureField = {
  id: string;
  label: string;
  kind: UnsysCanvasCaptureFieldKind;
  required?: boolean;
  options?: string[];
};

export type UnsysCanvasCaptureSchemaDoc = {
  schemaVersion: 1;
  name: string;
  version?: string;
  description?: string;
  includeEventTypes?: string[];
  excludeEventTypes?: string[];
  fields?: UnsysCanvasCaptureField[];
};

export type UnsysCanvasCaptureCatalogRef = {
  id: string;
  name: string;
  url?: string;
};

export type UnsysCanvasCaptureProblemRef = {
  id: string;
  title: string;
};

export type UnsysCanvasCaptureSchemaMeta = {
  mode: UnsysCanvasCaptureSchemaMode;
  catalog?: UnsysCanvasCaptureCatalogRef | null;
  problem?: UnsysCanvasCaptureProblemRef | null;
  custom?: {
    name: string;
    version?: string;
    includeEventTypes?: string[];
    excludeEventTypes?: string[];
    fields?: UnsysCanvasCaptureField[];
  } | null;
  extraFields?: Record<string, unknown>;
};

export type UnsysCanvasCapturedEvent = UnsysCanvasEvent & {
  hash: string;
};

export type UnsysCanvasCaptureSessionExport = {
  formatVersion: typeof UNSYS_CANVAS_CAPTURE_FORMAT_VERSION;
  sessionId: string;
  startedAt: number;
  endedAt: number | null;
  label: string;
  problemAsSeen: string;
  schema: UnsysCanvasCaptureSchemaMeta;
  events: UnsysCanvasCapturedEvent[];
};

export type UnsysCanvasCaptureSessionSummary = {
  sessionId: string;
  label: string;
  startedAt: number;
  endedAt: number | null;
  eventCount: number;
  byteSize: number;
};

export type UnsysCanvasCaptureStoreError = "unavailable" | "quota" | "private" | "unknown";

export type UnsysCanvasKvAdapter = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
};

export type UnsysCanvasCaptureRuntimeSnapshot = {
  enabled: boolean;
  sessionId: string | null;
  eventCount: number;
  label: string;
  schemaLabel: string;
  modelId: string;
  storageError: UnsysCanvasCaptureStoreError | null;
  tail: UnsysCanvasCapturedEvent[];
};

export const UNSYS_CANVAS_CAPTURE_ALWAYS_KEEP: readonly UnsysCanvasEventType[] = [
  "session:start",
  "session:end",
];
