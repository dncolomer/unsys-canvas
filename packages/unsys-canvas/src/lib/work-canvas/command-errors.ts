/**
 * Learner-facing messages when a canvas command's model call fails
 * or the reply cannot be used.
 */
import { UNSYS_CANVAS_COMMANDS } from "@/lib/work-canvas/work-canvas-commands";

const MODEL_KIND_LABEL: Record<string, string> = {
  ask: "Ask",
  check: "Check",
  "selective-compress": "Compress",
  "suggest-insight": "Suggest insight",
  "clear-overlaps": "Clear overlaps",
  declutter: "Declutter",
};

export function unsysCanvasCommandDisplayName(commandId?: string | null): string {
  const id = String(commandId || "").trim();
  if (!id || id === "ask") return "Ask";
  const catalog = UNSYS_CANVAS_COMMANDS.find((command) => command.id === id);
  if (catalog) return catalog.label;
  return MODEL_KIND_LABEL[id] ?? id;
}

function inferApiName(text: string, explicit?: string | null): string {
  const given = String(explicit || "").trim();
  if (given) return given;
  const lower = text.toLowerCase();
  if (lower.includes("openai")) return "OpenAI";
  if (lower.includes("anthropic") || lower.includes("claude")) return "Anthropic";
  return "xAI";
}

export function unsysCanvasErrorHttpStatus(text: string): number | null {
  const labeled = text.match(/\b(?:status|code|HTTP)\s*[:=]?\s*(\d{3})\b/i);
  if (labeled) return Number(labeled[1]);
  const parens = text.match(/\((\d{3})\)/);
  if (parens) return Number(parens[1]);
  const bare = text.match(/\b([1-9]\d{2})\b/);
  if (!bare) return null;
  const status = Number(bare[1]);
  return status >= 400 && status <= 599 ? status : null;
}

function statusReason(status: number, text: string): string | null {
  if (status === 401 || status === 403) return "Check the API key.";
  if (status === 429) return "The API is rate-limiting requests.";
  if (status === 402) return "The API account has no credit.";
  if (status >= 500) return "The API had a server error.";
  const cut = text
    .replace(/^[^:]*:\s*/, "")
    .replace(/\(\d{3}\)/g, "")
    .replace(/\b(?:status|code|HTTP)\s*[:=]?\s*\d{3}\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cut && cut.length < 180 ? cut : null;
}

export function formatUnsysCanvasApiError(input: {
  apiName?: string | null;
  status?: number | null;
  reason?: string | null;
  baseUrl?: string | null;
}): string {
  const api = inferApiName(`${input.apiName || ""} ${input.baseUrl || ""}`, input.apiName);
  const status = input.status != null && Number.isFinite(Number(input.status))
    ? Number(input.status)
    : null;
  if (status === 401 || status === 403) {
    return `the ${api} API returned ${status}. Check the API key.`;
  }
  if (status) {
    const reason = String(input.reason || "").trim();
    return reason
      ? `the ${api} API returned ${status} (${reason}).`
      : `the ${api} API returned ${status}.`;
  }
  const reason = String(input.reason || "").trim();
  return reason ? `the ${api} API failed (${reason}).` : `the ${api} API failed.`;
}

export function formatUnsysCanvasUnparseableReply(commandId?: string | null): string {
  const name = unsysCanvasCommandDisplayName(commandId);
  return `${name} couldn't use the model reply because it wasn't valid.`;
}

export function formatUnsysCanvasCommandError(
  error: unknown,
  input?: { commandId?: string | null; apiName?: string | null },
): string {
  const name = unsysCanvasCommandDisplayName(input?.commandId);
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const text = raw.replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();
  const api = inferApiName(text, input?.apiName);
  const status = unsysCanvasErrorHttpStatus(text);

  if (/no api key|no xai api key|missing api key/i.test(text)) {
    return `${name} couldn't run: no ${api} API key. Check the API key.`;
  }
  if (!text) {
    return `${name} couldn't run: the ${api} API failed.`;
  }
  if (status === 401 || status === 403 || /unauthorized|invalid api key|incorrect api key/i.test(text)) {
    return `${name} couldn't run: the ${api} API returned ${status ?? 401}. Check the API key.`;
  }
  if (/timed? ?out|aborted|aborterror/i.test(lower)) {
    return `${name} couldn't run: the ${api} API timed out.`;
  }
  if (
    /empty reply|not valid|unparseable|could not parse|couldn't parse|invalid json|isn't valid/i.test(
      lower,
    )
  ) {
    return formatUnsysCanvasUnparseableReply(input?.commandId);
  }
  if (status) {
    const reason = statusReason(status, text);
    return `${name} couldn't run: ${formatUnsysCanvasApiError({ apiName: api, status, reason })}`;
  }
  if (/api failed|canvas model failed|failed to generate/i.test(lower)) {
    return `${name} couldn't run: ${formatUnsysCanvasApiError({ apiName: api, reason: text })}`;
  }
  return `${name} couldn't run: ${text}`;
}
