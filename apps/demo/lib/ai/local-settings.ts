import { withPublicBase } from "@/lib/public-path";

export const CANVAS_CHAT_PATH = withPublicBase("/api/canvas-chat");

export const UNSYS_CANVAS_API_KEY_STORAGE = "unsys-canvas.apiKey";
export const UNSYS_CANVAS_BASE_URL_STORAGE = "unsys-canvas.baseUrl";
export const UNSYS_CANVAS_RAIL_COLLAPSED_STORAGE = "unsys-canvas.railCollapsed";
export const UNSYS_CANVAS_COLLAB_RELAY_STORAGE = "unsys-canvas.collabRelay";
export const UNSYS_CANVAS_APPEARANCE_STORAGE = "unsys-canvas.appearance";
export const UNSYS_CANVAS_THINKING_MODE_STORAGE = "unsys-canvas.thinkingMode";

/** Build-time default for the public demo relay. Override with NEXT_PUBLIC_COLLAB_RELAY_URL. */
/** Catalog index for Data capture. Override with NEXT_PUBLIC_CAPTURE_CATALOG_URL. */
export const DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL = (
  process.env.NEXT_PUBLIC_CAPTURE_CATALOG_URL || "https://catalog.uncertain.systems/v1/catalogs.json"
).trim();

export const UNSYS_CANVAS_CAPTURE_PREFS_STORAGE = "unsys-canvas.capturePrefs";

export type UnsysCanvasCapturePrefs = {
  enabled: boolean;
  label: string;
  schemaMode: "none" | "catalog" | "custom";
  catalogId: string;
  catalogName: string;
  problemId: string;
  problemTitle: string;
  customSchemaJson: string;
  extraFields: Record<string, string>;
};

export const DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS: UnsysCanvasCapturePrefs = {
  enabled: false,
  label: "",
  schemaMode: "none",
  catalogId: "",
  catalogName: "",
  problemId: "",
  problemTitle: "",
  customSchemaJson: "",
  extraFields: {},
};

function captureSchemaModeOf(value: unknown): UnsysCanvasCapturePrefs["schemaMode"] {
  if (value === "catalog" || value === "custom" || value === "none") return value;
  return DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS.schemaMode;
}

export function readUnsysCanvasCapturePrefs(): UnsysCanvasCapturePrefs {
  if (typeof window === "undefined") return { ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS };
  try {
    const raw = window.localStorage.getItem(UNSYS_CANVAS_CAPTURE_PREFS_STORAGE);
    if (!raw) return { ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS };
    const parsed = JSON.parse(raw) as Partial<UnsysCanvasCapturePrefs>;
    return {
      ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
      ...parsed,
      enabled: Boolean(parsed.enabled),
      schemaMode: captureSchemaModeOf(parsed.schemaMode),
      catalogId: String(parsed.catalogId || ""),
      catalogName: String(parsed.catalogName || ""),
      problemId: String(parsed.problemId || ""),
      problemTitle: String(parsed.problemTitle || ""),
      customSchemaJson: String(parsed.customSchemaJson || ""),
      extraFields: parsed.extraFields && typeof parsed.extraFields === "object" ? parsed.extraFields : {},
    };
  } catch {
    return { ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS };
  }
}

export function writeUnsysCanvasCapturePrefs(next: UnsysCanvasCapturePrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNSYS_CANVAS_CAPTURE_PREFS_STORAGE, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
}

export const DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL = (
  process.env.NEXT_PUBLIC_COLLAB_RELAY_URL ||
  "wss://unsys-canvas-collab-relay-production.up.railway.app"
).trim();

export type UnsysCanvasLocalSettings = {
  apiKey: string;
  baseUrl: string;
};

export function readUnsysCanvasLocalSettings(): UnsysCanvasLocalSettings {
  if (typeof window === "undefined") return { apiKey: "", baseUrl: "" };
  try {
    return {
      apiKey: String(window.localStorage.getItem(UNSYS_CANVAS_API_KEY_STORAGE) || "").trim(),
      baseUrl: String(window.localStorage.getItem(UNSYS_CANVAS_BASE_URL_STORAGE) || "").trim(),
    };
  } catch {
    return { apiKey: "", baseUrl: "" };
  }
}

export function writeUnsysCanvasLocalSettings(next: UnsysCanvasLocalSettings): void {
  if (typeof window === "undefined") return;
  try {
    if (next.apiKey) window.localStorage.setItem(UNSYS_CANVAS_API_KEY_STORAGE, next.apiKey);
    else window.localStorage.removeItem(UNSYS_CANVAS_API_KEY_STORAGE);
    if (next.baseUrl) window.localStorage.setItem(UNSYS_CANVAS_BASE_URL_STORAGE, next.baseUrl);
    else window.localStorage.removeItem(UNSYS_CANVAS_BASE_URL_STORAGE);
  } catch {
    /* storage blocked */
  }
}

export function readUnsysCanvasRailCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(UNSYS_CANVAS_RAIL_COLLAPSED_STORAGE) === "1";
  } catch {
    return false;
  }
}

export type UnsysCanvasAppearance = "light" | "dark";

/** First paint is always dark so SSR and the client match. Storage is read after mount. */
export function readUnsysCanvasAppearance(): UnsysCanvasAppearance {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = String(window.localStorage.getItem(UNSYS_CANVAS_APPEARANCE_STORAGE) || "").trim();
    return stored === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export type UnsysCanvasThinkingModeSetting = "open-world" | "frontier" | "probe-deck" | "surprise-margin";

export function readUnsysCanvasThinkingMode(): UnsysCanvasThinkingModeSetting {
  if (typeof window === "undefined") return "open-world";
  try {
    const stored = String(window.localStorage.getItem(UNSYS_CANVAS_THINKING_MODE_STORAGE) || "").trim();
    if (
      stored === "open-world" ||
      stored === "frontier" ||
      stored === "probe-deck" ||
      stored === "surprise-margin"
    ) {
      return stored;
    }
    return "open-world";
  } catch {
    return "open-world";
  }
}

export function writeUnsysCanvasThinkingMode(mode: UnsysCanvasThinkingModeSetting): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNSYS_CANVAS_THINKING_MODE_STORAGE, mode);
  } catch {
    /* storage blocked */
  }
}

export function writeUnsysCanvasAppearance(appearance: UnsysCanvasAppearance): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNSYS_CANVAS_APPEARANCE_STORAGE, appearance);
  } catch {
    /* storage blocked */
  }
}

export function writeUnsysCanvasRailCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNSYS_CANVAS_RAIL_COLLAPSED_STORAGE, collapsed ? "1" : "0");
  } catch {
    /* storage blocked */
  }
}

export function readUnsysCanvasCollabRelay(): string {
  if (typeof window === "undefined") return DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL;
  try {
    const stored = String(window.localStorage.getItem(UNSYS_CANVAS_COLLAB_RELAY_STORAGE) || "").trim();
    return stored || DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL;
  } catch {
    return DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL;
  }
}

export function writeUnsysCanvasCollabRelay(url: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = String(url || "").trim();
    if (next) window.localStorage.setItem(UNSYS_CANVAS_COLLAB_RELAY_STORAGE, next);
    else window.localStorage.removeItem(UNSYS_CANVAS_COLLAB_RELAY_STORAGE);
  } catch {
    /* storage blocked */
  }
}

export function unsysCanvasChatHeaders(settings: UnsysCanvasLocalSettings): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (settings.apiKey) headers["x-ai-api-key"] = settings.apiKey;
  if (settings.baseUrl) headers["x-ai-base-url"] = settings.baseUrl;
  return headers;
}
