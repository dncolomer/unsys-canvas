/**
 * Surprise Margin: at most three one-line signals, never auto-placed.
 */

export const UNSYS_CANVAS_SURPRISE_MARGIN_MAX = 3;
export const UNSYS_CANVAS_SURPRISE_PULL_LABEL = "Pull onto board";
export const UNSYS_CANVAS_SURPRISE_REFRESH_LABEL = "Pulse";
export const UNSYS_CANVAS_SURPRISE_PAUSE_MS = 1800;

export type UnsysCanvasSurpriseSignalKind = "implication" | "uncertainty" | "observation";

export type UnsysCanvasSurpriseSignal = {
  kind: UnsysCanvasSurpriseSignalKind;
  label: string;
  text: string;
};

export const UNSYS_CANVAS_SURPRISE_SIGNAL_LABEL: Record<UnsysCanvasSurpriseSignalKind, string> = {
  implication: "Next implication",
  uncertainty: "Sharpest uncertainty",
  observation: "Concrete observation",
};

function clipLine(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  const tryParse = (value: string) => {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
    return null;
  };
  const direct = tryParse(text);
  if (direct) return direct;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return tryParse(text.slice(start, end + 1));
  return null;
}

function pick(rec: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === "string" && value.trim()) return clipLine(value);
  }
  return "";
}

/** Parse at most three terse signals from a model reply. */
export function parseUnsysCanvasSurpriseSignals(raw: string | null | undefined): UnsysCanvasSurpriseSignal[] {
  const text = String(raw || "").trim();
  if (!text) return [];
  const json = extractJsonObject(text);
  const out: UnsysCanvasSurpriseSignal[] = [];
  const push = (kind: UnsysCanvasSurpriseSignalKind, value: string) => {
    if (!value || out.some((item) => item.kind === kind)) return;
    out.push({
      kind,
      label: UNSYS_CANVAS_SURPRISE_SIGNAL_LABEL[kind],
      text: value,
    });
  };
  if (json) {
    push(
      "implication",
      pick(json, ["implication", "nextImplication", "next", "predicts"]),
    );
    push(
      "uncertainty",
      pick(json, ["uncertainty", "sharpestUncertainty", "poke", "leap"]),
    );
    push(
      "observation",
      pick(json, ["observation", "concreteObservation", "toy", "case"]),
    );
    const signals = Array.isArray(json.signals) ? json.signals : [];
    for (const item of signals) {
      if (typeof item === "string") {
        if (out.length < 3) {
          const kind: UnsysCanvasSurpriseSignalKind =
            out.length === 0 ? "implication" : out.length === 1 ? "uncertainty" : "observation";
          push(kind, clipLine(item));
        }
        continue;
      }
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const kindRaw = String(rec.kind || rec.type || "").toLowerCase();
      const body = clipLine(String(rec.text || rec.line || rec.body || ""));
      if (kindRaw.includes("uncert") || kindRaw.includes("poke")) push("uncertainty", body);
      else if (kindRaw.includes("obs") || kindRaw.includes("toy")) push("observation", body);
      else push("implication", body);
    }
  }
  if (out.length) return out.slice(0, UNSYS_CANVAS_SURPRISE_MARGIN_MAX);
  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
    .filter((line) => line && !line.startsWith("{"))
    .slice(0, 3)
    .map((line) => clipLine(line))
    .filter(Boolean);
  const kinds: UnsysCanvasSurpriseSignalKind[] = ["implication", "uncertainty", "observation"];
  return lines.map((line, index) => ({
    kind: kinds[index] ?? "observation",
    label: UNSYS_CANVAS_SURPRISE_SIGNAL_LABEL[kinds[index] ?? "observation"],
    text: line,
  }));
}
