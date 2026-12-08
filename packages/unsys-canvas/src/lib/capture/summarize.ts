import type { UnsysCanvasCapturedEvent } from "@/lib/capture/types";

function clip(text: unknown, n = 48): string {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  if (value.length <= n) return value;
  return `${value.slice(0, n - 1)}…`;
}

export function summarizeCaptureEvent(event: UnsysCanvasCapturedEvent | { type: string; payload?: Record<string, unknown> }): string {
  const payload = event.payload ?? {};
  switch (event.type) {
    case "session:start":
      return "session start";
    case "session:end":
      return "session end";
    case "idle":
      return `idle ${Math.round(Number(payload.durationMs) || 0)}ms`;
    case "stroke":
      return `stroke ${Number(payload.pointCount) || 0} pts ${Math.round(Number(payload.durationMs) || 0)}ms`;
    case "element:added":
      return `added ${payload.type ?? "element"} ${payload.id ?? ""}`.trim();
    case "element:updated":
      return `revised ${payload.id ?? ""}`.trim();
    case "element:deleted":
      return `deleted ${payload.id ?? ""}`.trim();
    case "text:edited":
      return `text ${clip(payload.to || payload.from)}`;
    case "prompt:submit":
      return `prompt ${clip(payload.text)}`;
    case "prompt:reply":
      return `reply ${clip(payload.text)}`;
    case "prompt:reply-disposition":
      return `reply ${String(payload.disposition ?? "")}`;
    case "command:run":
      return `command ${payload.id ?? ""}`.trim();
    case "command:complete":
      return `complete ${payload.id ?? ""}`.trim();
    case "tool:changed":
      return `tool ${payload.to ?? ""}`.trim();
    case "selection:changed":
      return "selection";
    case "viewport:changed":
      return "viewport";
    case "undo":
      return "undo";
    case "redo":
      return "redo";
    default:
      return event.type;
  }
}

export function formatCaptureClock(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(undefined, { hour12: false });
}
