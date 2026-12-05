import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-error-envelope";
import { getChat, getPlatformChatConfig, resolveRequestChatApiKey } from "@/lib/ai/chat";
import {
  handleCanvasModelRequest,
  type UnsysCanvasRunModel,
} from "unsys-canvas/core";
import { unsysCanvasXaiModel } from "@/lib/xai-models";
import type { XaiResponse } from "@/lib/xai-client";

function createServerRunModel(input: {
  apiKey: string;
  baseURL: string;
}): UnsysCanvasRunModel {
  return async (request) => {
    const chat = getChat();
    const response = (await chat.complete(request.messages, {
      model: unsysCanvasXaiModel(request.commandId),
      maxTokens: request.maxTokens,
      temperature: 0.55,
      fetchTimeout: request.timeoutMs,
      retries: 1,
      apiKey: input.apiKey,
      baseURL: input.baseURL,
      responseFormat: request.responseFormat === "text" ? undefined : "json",
    })) as XaiResponse<string | Record<string, unknown>>;
    if (!response.success || response.data == null) {
      throw new Error(response.error || "Canvas chat failed");
    }
    const text =
      typeof response.data === "string" ? response.data : JSON.stringify(response.data);
    return { text };
  };
}

export async function handleCanvasChat(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const headerKey = req.headers.get("x-ai-api-key");
    const apiKey = resolveRequestChatApiKey(headerKey);
    if (!apiKey) {
      return jsonError(
        401,
        "No API key. Set XAI_API_KEY or AI_API_KEY in .env.local, or paste a key in Settings.",
        "unauthorized",
      );
    }
    const headerBase = String(req.headers.get("x-ai-base-url") || "").trim();
    const platform = getPlatformChatConfig();
    const baseURL = headerBase.replace(/\/+$/, "") || platform.baseURL;
    const result = await handleCanvasModelRequest(body, {
      runModel: createServerRunModel({ apiKey, baseURL }),
      signal: req.signal,
    });
    if (!result.ok) {
      return jsonError(result.status, result.error);
    }
    return NextResponse.json({
      message: result.text,
      canvasElements: result.elements,
      raw: result.raw,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    return jsonError(500, message);
  }
}
