import {
  UNSYS_CANVAS_CAPTURE_FORMAT_VERSION,
  type UnsysCanvasCaptureSchemaMeta,
  type UnsysCanvasCaptureSessionExport,
  type UnsysCanvasCapturedEvent,
} from "@/lib/capture/types";

export function buildCaptureSessionExport(input: {
  sessionId: string;
  startedAt: number;
  endedAt?: number | null;
  label?: string;
  problemAsSeen?: string;
  schema?: UnsysCanvasCaptureSchemaMeta | null;
  events: UnsysCanvasCapturedEvent[];
}): UnsysCanvasCaptureSessionExport {
  return {
    formatVersion: UNSYS_CANVAS_CAPTURE_FORMAT_VERSION,
    sessionId: input.sessionId,
    startedAt: input.startedAt,
    endedAt: input.endedAt ?? null,
    label: String(input.label ?? "").trim(),
    problemAsSeen: String(input.problemAsSeen ?? ""),
    schema: {
      mode: input.schema?.mode ?? "none",
      catalog: input.schema?.catalog ?? null,
      problem: input.schema?.problem ?? null,
      custom: input.schema?.custom ?? null,
      extraFields: input.schema?.extraFields ?? {},
    },
    events: input.events,
  };
}

export function buildCaptureBundleExport(sessions: UnsysCanvasCaptureSessionExport[]): {
  formatVersion: number;
  sessions: UnsysCanvasCaptureSessionExport[];
} {
  return {
    formatVersion: UNSYS_CANVAS_CAPTURE_FORMAT_VERSION,
    sessions,
  };
}

export function captureSessionByteSize(session: UnsysCanvasCaptureSessionExport): number {
  return new TextEncoder().encode(JSON.stringify(session)).byteLength;
}

export function formatCaptureByteSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1000 * 1000) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function captureSchemaLabel(schema: UnsysCanvasCaptureSchemaMeta | null | undefined): string {
  const mode = schema?.mode ?? "none";
  if (mode === "catalog") {
    const catalog = schema?.catalog?.name || schema?.catalog?.id || "Catalog";
    const problem = schema?.problem?.title || schema?.problem?.id;
    return problem ? `${catalog} · ${problem}` : catalog;
  }
  if (mode === "custom") {
    const name = schema?.custom?.name || "Custom schema";
    const version = schema?.custom?.version;
    return version ? `${name} ${version}` : name;
  }
  return "None (raw events only)";
}
