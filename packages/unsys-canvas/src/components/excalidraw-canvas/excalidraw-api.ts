import {
  UNSYS_CANVAS_VIEWPORT_OPTS,
  normalizeUnsysCanvasElements,
  serializeUnsysCanvasScene,
  type UnsysCanvasAppState,
  type UnsysCanvasElement,
  type UnsysCanvasFiles,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";
import {
  unsysCanvasPersistedViewBackground,
  unsysCanvasRestoreLatexSourceGlyphs,
} from "@/lib/work-canvas/work-canvas-latex";

export type LiveExcalidrawAppState = UnsysCanvasAppState & {
  width?: number;
  height?: number;
  offsetLeft?: number;
  offsetTop?: number;
  scrollX?: number;
  scrollY?: number;
  zoom?: { value?: number } | number;
  selectedElementIds?: Record<string, boolean>;
  cursorButton?: string | null;
  isResizing?: boolean;
  isRotating?: boolean;
  draggingElement?: unknown;
  editingElement?: unknown;
  minimapEnabled?: boolean;
  openDialog?: { name?: string } | null;
  elementsToHighlight?: unknown;
};

export type LiveViewportTarget =
  | UnsysCanvasElement
  | readonly UnsysCanvasElement[]
  | UnsysCanvasElement[]
  | { x: number; y: number; width?: number; height?: number }
  | string;

export type LiveViewportOpts = {
  target: LiveViewportTarget;
  fit?: "scale-down" | "contain" | "none";
  animation?: boolean | { duration?: number };
};

export type LiveActiveTool = { type: string; locked?: boolean };
export type LiveActiveToolOpts = { keepSelection?: boolean; toggle?: boolean };

/** Methods this board calls on the live instance. */
export type LiveExcalidrawAPI = {
  updateScene: (scene: {
    elements?: readonly UnsysCanvasElement[];
    appState?: Partial<LiveExcalidrawAppState>;
    files?: UnsysCanvasFiles;
    collaborators?: Map<string, unknown>;
  }) => void;
  getSceneElements: () => readonly UnsysCanvasElement[];
  getSceneElementsIncludingDeleted?: () => readonly UnsysCanvasElement[];
  getAppState: () => LiveExcalidrawAppState;
  getFiles: () => UnsysCanvasFiles;
  setViewport: (opts: LiveViewportOpts | null) => void;
  refresh?: () => void;
  setActiveTool?: (tool: LiveActiveTool, opts?: LiveActiveToolOpts) => void;
};

export type WorkCanvasPngExportInput = {
  elements: readonly UnsysCanvasElement[];
  appState?: Partial<LiveExcalidrawAppState> | LiveExcalidrawAppState;
  files?: UnsysCanvasFiles | null;
  theme?: "light" | "dark";
  environment?: {
    createCanvas?: () => HTMLCanvasElement;
    createImage?: () => HTMLImageElement;
    createPath?: (d: string) => Path2D;
    document?: Document;
  };
};

export type CommitSceneInput = {
  elements?: readonly UnsysCanvasElement[];
  appState?: Partial<LiveExcalidrawAppState>;
  files?: UnsysCanvasFiles;
  collaborators?: Map<string, unknown>;
};

export type CommitSceneOptions = {
  /** When true (default), suppress event observe for programmatic writes. */
  remote?: boolean;
  applyingRemote?: { current: boolean };
  scrollTo?: readonly UnsysCanvasElement[] | null;
};

export function liveSceneElements(
  api: LiveExcalidrawAPI | null | undefined,
): UnsysCanvasElement[] {
  if (!api) return [];
  return [...(api.getSceneElementsIncludingDeleted?.() ?? api.getSceneElements() ?? [])];
}

export function liveWorkCanvasScene(
  api: LiveExcalidrawAPI | null | undefined,
  includingDeleted = false,
): UnsysCanvasScene {
  return serializeUnsysCanvasScene({
    elements: includingDeleted ? liveSceneElements(api) : [...(api?.getSceneElements() ?? [])],
    appState: api?.getAppState() ?? {},
    files: api?.getFiles() ?? {},
  });
}

type ApplyingRemoteFlag = { current: boolean; locks?: number };

function lockApplyingRemote(flag: ApplyingRemoteFlag) {
  flag.locks = (flag.locks ?? 0) + 1;
  flag.current = true;
}

function unlockApplyingRemote(flag: ApplyingRemoteFlag) {
  queueMicrotask(() => {
    const next = (flag.locks ?? 1) - 1;
    flag.locks = next;
    if (next <= 0) {
      flag.locks = 0;
      flag.current = false;
    }
  });
}

export function followViewport(
  api: LiveExcalidrawAPI | null | undefined,
  target: LiveViewportTarget | null | undefined,
  opts: Pick<LiveViewportOpts, "fit" | "animation"> = UNSYS_CANVAS_VIEWPORT_OPTS,
): boolean {
  if (!api || target == null) return false;
  const list = (Array.isArray(target) ? [...target] : [target]) as UnsysCanvasElement[];
  if (!list.length) return false;
  api.setViewport({
    target: list,
    fit: opts.fit ?? UNSYS_CANVAS_VIEWPORT_OPTS.fit,
    animation: opts.animation ?? UNSYS_CANVAS_VIEWPORT_OPTS.animation,
  });
  return true;
}

export function setLiveActiveTool(
  api: LiveExcalidrawAPI | null | undefined,
  tool: LiveActiveTool,
  opts?: LiveActiveToolOpts,
): boolean {
  if (!api?.setActiveTool) return false;
  api.setActiveTool(tool, opts);
  return true;
}

function exportBindingTargetId(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as { elementId?: unknown }).elementId;
  return typeof id === "string" && id.trim() ? id : null;
}

function snapshotWorkCanvasExportElements(
  elements: readonly UnsysCanvasElement[],
): UnsysCanvasElement[] {
  const live: UnsysCanvasElement[] = [];
  for (const el of elements) {
    if (el && !el.isDeleted) live.push(el);
  }
  try {
    return JSON.parse(JSON.stringify(live)) as UnsysCanvasElement[];
  } catch {
    return live.map((el) => ({ ...el }));
  }
}

function exportArrowBinding(
  raw: unknown,
  ids: Set<string>,
): Record<string, unknown> | null {
  const elementId = exportBindingTargetId(raw);
  if (!elementId || !ids.has(elementId)) return null;
  const rec = raw as Record<string, unknown>;
  return {
    ...rec,
    elementId,
    // restoreElements looks up the target unless mode is set; skip that path.
    mode: typeof rec.mode === "string" && rec.mode ? rec.mode : "orbit",
    fixedPoint: Array.isArray(rec.fixedPoint) ? rec.fixedPoint : [0.5, 0.5],
  };
}

/**
 * Snapshot the live scene and drop arrow bindings restoreElements cannot
 * repair. exportScene logs `Could not repair binding for element "undefined"`
 * when start/endBinding has no mode and the target is missing from the map.
 */
export function sanitizeWorkCanvasExportElements(
  elements: readonly UnsysCanvasElement[],
): UnsysCanvasElement[] {
  const snap = snapshotWorkCanvasExportElements(elements);
  const ids = new Set<string>();
  for (const el of snap) {
    if (typeof el.id === "string" && el.id) ids.add(el.id);
  }
  return snap.map((el) => {
    if (!el.startBinding && !el.endBinding) return el;
    return {
      ...el,
      startBinding: exportArrowBinding(el.startBinding, ids),
      endBinding: exportArrowBinding(el.endBinding, ids),
    };
  });
}

export async function exportWorkCanvasPng(input: WorkCanvasPngExportInput): Promise<Blob> {
  const elements = unsysCanvasRestoreLatexSourceGlyphs(
    sanitizeWorkCanvasExportElements(input.elements),
  );
  const viewBackgroundColor = unsysCanvasPersistedViewBackground(
    input.appState as { viewBackgroundColor?: unknown } | undefined,
    "#0a0a0a",
  );
  const appState = {
    ...(input.appState ?? {}),
    viewBackgroundColor,
  };
  const files = input.files ?? {};
  const environment = input.environment;
  const { exportScene } = await import("@excalidraw/excalidraw");
  return exportScene({
    type: "png",
    data: {
      elements: elements as never,
      appState: appState as never,
      files: files as never,
    },
    config: {
      theme: input.theme === "light" ? "light" : "dark",
      canvasBackgroundColor: viewBackgroundColor,
      ...(environment ? { environment } : {}),
    },
  });
}

export async function exportWorkCanvasPngDataUrl(
  input: WorkCanvasPngExportInput,
): Promise<string | null> {
  if (!sanitizeWorkCanvasExportElements(input.elements).length) return null;
  const blob = await exportWorkCanvasPng(input);
  if (!blob || blob.size === 0) return null;
  if (typeof FileReader !== "undefined") {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string) || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  const buf = Buffer.from(await blob.arrayBuffer());
  return `data:${blob.type || "image/png"};base64,${buf.toString("base64")}`;
}

export function commitScene(
  api: LiveExcalidrawAPI | null | undefined,
  next: CommitSceneInput,
  options?: CommitSceneOptions,
): boolean {
  if (!api) return false;
  const remote = options?.remote !== false;
  const flag = options?.applyingRemote as ApplyingRemoteFlag | undefined;
  if (remote && flag) lockApplyingRemote(flag);
  try {
    api.updateScene(
      next.elements ? { ...next, elements: normalizeUnsysCanvasElements(next.elements) } : next,
    );
    if (options?.scrollTo?.length) {
      followViewport(api, options.scrollTo);
    }
    return true;
  } finally {
    if (remote && flag) unlockApplyingRemote(flag);
  }
}
