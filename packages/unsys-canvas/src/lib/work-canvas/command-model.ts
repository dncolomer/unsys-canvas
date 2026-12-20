/**
 * Host LLM contract. The package builds prompts from the registry; the host
 * only executes a model. Server routes must accept commandId + context, never
 * caller-supplied messages.
 */
import {
  buildUnsysCanvasCommandPrompt,
  extractUnsysCanvasCommandContext,
  getUnsysCanvasCommand,
  isUnsysCanvasKnownCommandId,
  parseUnsysCanvasCommandResponse,
  type UnsysCanvasCommandContextPayload,
  type UnsysCanvasHostCommandSpec,
  type UnsysCanvasJsonSchema,
  type UnsysCanvasModelMessage,
  type UnsysCanvasParsedCommandReply,
  type UnsysCanvasResponseFormat,
  compactUnsysCanvasContextElement,
} from "@/lib/work-canvas/command-registry";
import type { UnsysCanvasElement, UnsysCanvasScene } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasWorkspaceInput } from "@/lib/work-canvas/work-canvas-prompts";
import { formatUnsysCanvasApiError } from "@/lib/work-canvas/command-errors";

export type UnsysCanvasModelRequest = {
  commandId: string;
  messages: UnsysCanvasModelMessage[];
  responseFormat: UnsysCanvasResponseFormat;
  jsonSchema?: UnsysCanvasJsonSchema;
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
  context: UnsysCanvasCommandContextPayload;
};

export type UnsysCanvasModelResult = { text: string };

export type UnsysCanvasRunModel = (
  request: UnsysCanvasModelRequest,
) => Promise<UnsysCanvasModelResult>;

const INJECTION_KEYS = new Set([
  "messages",
  "system",
  "user",
  "prompt",
  "thought",
  "instructions",
  "systemPrompt",
]);

export type UnsysCanvasModelClientBody = {
  commandId: string;
  context: UnsysCanvasCommandContextPayload;
};

export type UnsysCanvasModelHandlerOk = UnsysCanvasParsedCommandReply & {
  ok: true;
};

export type UnsysCanvasModelHandlerErr = {
  ok: false;
  status: number;
  error: string;
};

export type UnsysCanvasModelHandlerResult = UnsysCanvasModelHandlerOk | UnsysCanvasModelHandlerErr;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function validateContext(
  raw: unknown,
  commandId: string,
): { ok: true; context: UnsysCanvasCommandContextPayload } | { ok: false; error: string } {
  const rec = asRecord(raw);
  if (!rec) return { ok: false, error: "context is required" };
  for (const key of Object.keys(rec)) {
    if (INJECTION_KEYS.has(key) && key !== "prompt") {
      return { ok: false, error: "context contains disallowed fields" };
    }
  }
  if (rec.commandId != null && String(rec.commandId).trim() !== commandId) {
    return { ok: false, error: "context.commandId does not match commandId" };
  }
  const selected = Array.isArray(rec.selectedElements)
    ? rec.selectedElements.map(compactUnsysCanvasContextElement).filter(Boolean)
    : [];
  const live = Array.isArray(rec.liveElements)
    ? rec.liveElements.map(compactUnsysCanvasContextElement).filter(Boolean)
    : undefined;
  const prompt =
    typeof rec.prompt === "string" ? rec.prompt.replace(/\s+/g, " ").trim().slice(0, 4_000) : "";
  const boardLabel =
    typeof rec.boardLabel === "string" ? rec.boardLabel.trim().slice(0, 80) : undefined;
  const workspace = rec.workspace && typeof rec.workspace === "object" ? rec.workspace : undefined;
  const context: UnsysCanvasCommandContextPayload = {
    selectedElements: selected as UnsysCanvasCommandContextPayload["selectedElements"],
  };
  if (live?.length) context.liveElements = live as UnsysCanvasCommandContextPayload["liveElements"];
  if (prompt) context.prompt = prompt;
  if (boardLabel) context.boardLabel = boardLabel;
  if (workspace) context.workspace = workspace as UnsysCanvasWorkspaceInput;
  if (typeof rec.spatialGraph === "string" && rec.spatialGraph.trim()) {
    context.spatialGraph = rec.spatialGraph.trim().slice(0, 12_000);
  }
  return { ok: true, context };
}

/**
 * Parse a client POST body. Rejects unknown command ids and any attempt to
 * supply model messages or system/user prompts at the top level.
 */
export function parseUnsysCanvasModelClientBody(
  body: unknown,
  extras: readonly UnsysCanvasHostCommandSpec[] = [],
): { ok: true; commandId: string; context: UnsysCanvasCommandContextPayload } | UnsysCanvasModelHandlerErr {
  const rec = asRecord(body);
  if (!rec) return { ok: false, status: 400, error: "JSON object required" };
  for (const key of ["messages", "system", "systemPrompt", "instructions", "user"]) {
    if (key in rec) {
      return { ok: false, status: 400, error: "Only commandId and context are allowed" };
    }
  }
  const commandId = String(rec.commandId || rec.canvasAskKind || "").trim();
  if (!commandId) return { ok: false, status: 400, error: "commandId is required" };
  if (!isUnsysCanvasKnownCommandId(commandId, extras)) {
    return { ok: false, status: 400, error: `Unknown command id: ${commandId}` };
  }
  const command = getUnsysCanvasCommand(commandId, extras);
  if (!command?.needsModel && !command?.buildPrompt) {
    return { ok: false, status: 400, error: `Command does not use a model: ${commandId}` };
  }
  let contextRaw = rec.context;
  if (!contextRaw) {
    contextRaw = {
      selectedElements: rec.selectedElements,
      liveElements: rec.liveElements,
      prompt: rec.thought ?? rec.prompt,
    };
  }
  const context = validateContext(contextRaw, commandId);
  if (!context.ok) return { ok: false, status: 400, error: context.error };
  return { ok: true, commandId, context: context.context };
}

export function buildUnsysCanvasModelRequest(input: {
  commandId: string;
  scene?: UnsysCanvasScene | null;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  prompt?: string | null;
  workspace?: UnsysCanvasWorkspaceInput | null;
  context?: UnsysCanvasCommandContextPayload;
  extras?: readonly UnsysCanvasHostCommandSpec[];
  signal?: AbortSignal;
}): UnsysCanvasModelRequest {
  const extras = input.extras ?? [];
  const command = getUnsysCanvasCommand(input.commandId, extras);
  if (!command) {
    throw new Error(`Unknown canvas command: ${input.commandId}`);
  }
  const context =
    input.context ??
    extractUnsysCanvasCommandContext({
      commandId: input.commandId,
      scene: input.scene,
      selectedElements: input.selectedElements,
      prompt: input.prompt,
      workspace: input.workspace,
    });
  const built = buildUnsysCanvasCommandPrompt(input.commandId, context, extras);
  return {
    commandId: input.commandId,
    messages: built.messages,
    responseFormat: built.responseFormat,
    jsonSchema: built.jsonSchema,
    maxTokens: built.maxTokens,
    timeoutMs: built.timeoutMs,
    signal: input.signal,
    context,
  };
}

/**
 * Server helper: build the prompt from the package registry, then call the
 * host-provided model. Mount this in an API route. The API key stays on the server.
 */
export async function handleCanvasModelRequest(
  body: unknown,
  options: {
    runModel: UnsysCanvasRunModel;
    extras?: readonly UnsysCanvasHostCommandSpec[];
    signal?: AbortSignal;
  },
): Promise<UnsysCanvasModelHandlerResult> {
  const parsed = parseUnsysCanvasModelClientBody(body, options.extras);
  if (!parsed.ok) return parsed;
  try {
    const request = buildUnsysCanvasModelRequest({
      commandId: parsed.commandId,
      context: parsed.context,
      extras: options.extras,
      signal: options.signal,
    });
    const result = await options.runModel(request);
    const text = String(result?.text ?? "");
    const reply = parseUnsysCanvasCommandResponse(parsed.commandId, text, options.extras);
    return { ok: true, ...reply };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Canvas model failed";
    return { ok: false, status: 500, error: message };
  }
}

export async function handleCanvasModelHttpRequest(
  req: Request,
  options: {
    runModel: UnsysCanvasRunModel;
    extras?: readonly UnsysCanvasHostCommandSpec[];
  },
): Promise<Response> {
  const body = await req.json().catch(() => null);
  const result = await handleCanvasModelRequest(body, {
    runModel: options.runModel,
    extras: options.extras,
    signal: req.signal,
  });
  if (!result.ok) {
    return Response.json(
      { error: { message: result.error } },
      { status: result.status },
    );
  }
  return Response.json({
    message: result.text,
    canvasElements: result.elements,
    raw: result.raw,
  });
}

export type UnsysCanvasXaiRunnerOptions = {
  getApiKey: () => string | null | Promise<string | null>;
  getBaseUrl?: () => string | null | Promise<string | null>;
  model?: string | ((commandId: string) => string);
  reasoningEffort?: "low" | "medium" | "high";
  fetch?: typeof fetch;
};

function choiceContent(data: Record<string, unknown>): string {
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const first = choices[0];
  if (!first || typeof first !== "object") return "";
  const message = (first as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part ? String(part.text || "") : ""))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function modelSendsReasoningEffort(model: string): boolean {
  const id = model.toLowerCase();
  if (!id || id.includes("non-reasoning")) return false;
  return /^grok-4\.(5|6|7)/.test(id) || (id.includes("grok-4.20") && id.includes("reasoning"));
}

/**
 * Browser (or Node) OpenAI-compatible Chat Completions runner. Default base URL
 * is xAI. The host supplies the API key; the package never reads env secrets.
 */
export function createUnsysCanvasXaiBrowserRunner(
  options: UnsysCanvasXaiRunnerOptions,
): UnsysCanvasRunModel {
  const fetchImpl = options.fetch ?? fetch;
  return async (request) => {
    const apiKey = String((await options.getApiKey()) || "").trim();
    if (!apiKey) {
      throw new Error("No xAI API key.");
    }
    const baseURL =
      String((await options.getBaseUrl?.()) || "").replace(/\/+$/, "") || "https://api.x.ai/v1";
    const model =
      typeof options.model === "function"
        ? options.model(request.commandId)
        : options.model || "grok-4.7";
    const timeout = request.timeoutMs || 60_000;
    const signal = request.signal ?? AbortSignal.timeout(timeout);
    const body: Record<string, unknown> = {
      model,
      messages: request.messages,
      max_tokens: request.maxTokens,
      temperature: 0.55,
    };
    if (request.responseFormat === "json") {
      body.response_format = { type: "json_object" };
    } else if (request.responseFormat === "json_schema" && request.jsonSchema) {
      body.response_format = { type: "json_schema", json_schema: request.jsonSchema };
    }
    if (modelSendsReasoningEffort(model)) {
      body.reasoning_effort = options.reasoningEffort ?? "low";
    }
    const response = await fetchImpl(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const err = data.error;
      const message =
        typeof err === "string"
          ? err
          : err && typeof err === "object" && "message" in err
            ? String((err as { message?: unknown }).message || "")
            : "";
      const apiName = /x\.ai/i.test(baseURL) ? "xAI" : "model";
      throw new Error(
        formatUnsysCanvasApiError({
          apiName,
          status: response.status,
          reason: message.trim(),
          baseUrl: baseURL,
        }),
      );
    }
    const text = choiceContent(data).trim();
    if (!text) throw new Error("Canvas chat returned an empty reply.");
    return { text };
  };
}

/** @deprecated Use createUnsysCanvasXaiBrowserRunner */
export const createUnsysCanvasOpenAiCompatibleRunner = createUnsysCanvasXaiBrowserRunner;

/**
 * Client runner that posts commandId + extracted context to a host API route
 * which must call `handleCanvasModelRequest`. Messages are not sent.
 */
export function createUnsysCanvasModelProxyRunner(options: {
  url: string;
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  fetch?: typeof fetch;
}): UnsysCanvasRunModel {
  const fetchImpl = options.fetch ?? fetch;
  return async (request) => {
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers ? await options.headers() : {}),
    };
    const response = await fetchImpl(options.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        commandId: request.commandId,
        context: request.context,
      }),
      signal: request.signal ?? AbortSignal.timeout(request.timeoutMs || 60_000),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const err = asRecord(data.error);
      const message =
        (err && typeof err.message === "string" && err.message) ||
        (typeof data.error === "string" ? data.error : "") ||
        `the model API returned ${response.status}`;
      throw new Error(message);
    }
    const raw =
      typeof data.raw === "string" && data.raw.trim()
        ? data.raw
        : typeof data.message === "string"
          ? data.message
          : "";
    if (!raw.trim()) throw new Error("Canvas chat returned an empty reply.");
    return { text: raw };
  };
}

export async function runUnsysCanvasModelAsk(
  runModel: UnsysCanvasRunModel,
  input: {
    commandId: string;
    scene: UnsysCanvasScene;
    selectedElements: readonly UnsysCanvasElement[];
    prompt?: string | null;
    workspace?: UnsysCanvasWorkspaceInput | null;
    extras?: readonly UnsysCanvasHostCommandSpec[];
    signal?: AbortSignal;
  },
): Promise<UnsysCanvasParsedCommandReply> {
  const request = buildUnsysCanvasModelRequest(input);
  const result = await runModel(request);
  return parseUnsysCanvasCommandResponse(input.commandId, result.text, input.extras);
}
