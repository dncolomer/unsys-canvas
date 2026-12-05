/**
 * Demo LLM runners. Prompts and parsing live in `unsys-canvas`.
 * GitHub Pages talks to xAI from the browser. Local `next dev` posts
 * commandId + context to `/api/canvas-chat`.
 */
import {
  CANVAS_CHAT_PATH,
  unsysCanvasChatHeaders,
  type UnsysCanvasLocalSettings,
} from "@/lib/ai/local-settings";
import {
  createUnsysCanvasModelProxyRunner,
  createUnsysCanvasXaiBrowserRunner,
  type UnsysCanvasRunModel,
} from "unsys-canvas/core";
import { unsysCanvasXaiModel } from "@/lib/xai-models";

export function canvasChatUsesClient(): boolean {
  return process.env.NEXT_PUBLIC_CANVAS_CHAT_CLIENT === "1";
}

export function createDemoCanvasRunModel(settings: UnsysCanvasLocalSettings): UnsysCanvasRunModel {
  if (canvasChatUsesClient()) {
    return createUnsysCanvasXaiBrowserRunner({
      getApiKey: () => settings.apiKey,
      getBaseUrl: () => settings.baseUrl,
      model: (commandId) => unsysCanvasXaiModel(commandId),
    });
  }
  return createUnsysCanvasModelProxyRunner({
    url: CANVAS_CHAT_PATH,
    headers: () => unsysCanvasChatHeaders(settings),
  });
}
