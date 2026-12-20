/**
 * Per-feature switches for the spatial thinking tools.
 * Host props can lock a tool off. The thinker can toggle anything the host left on.
 */

export const UNSYS_CANVAS_SPATIAL_FEATURE_IDS = [
  "region",
  "radar",
  "tethers",
  "math",
  "inspect",
  "bookmarks",
  "ghosts",
  "poke",
  "lens-first-principles",
  "lens-steelman",
  "lens-falsify",
  "lens-example",
  "crystallize",
  "unpack",
  "fork-ghosts",
  "distill-seed",
] as const;

export type UnsysCanvasSpatialFeatureId = (typeof UNSYS_CANVAS_SPATIAL_FEATURE_IDS)[number];

export type UnsysCanvasSpatialFeatures = Partial<Record<UnsysCanvasSpatialFeatureId, boolean>>;

export type UnsysCanvasSpatialFeatureState = Record<UnsysCanvasSpatialFeatureId, boolean>;

export const UNSYS_CANVAS_SPATIAL_FEATURE_LABELS: Record<UnsysCanvasSpatialFeatureId, string> = {
  region: "Region lock",
  radar: "Tension radar",
  tethers: "Semantic tethers",
  math: "Quick math",
  inspect: "Inspect graph",
  bookmarks: "Region bookmarks",
  ghosts: "Ghost accept / dismiss",
  poke: "Stress-test",
  "lens-first-principles": "First principles",
  "lens-steelman": "Steelman",
  "lens-falsify": "Falsify",
  "lens-example": "Example",
  crystallize: "Crystallize",
  unpack: "Unpack",
  "fork-ghosts": "Fork",
  "distill-seed": "Seed",
};

export function defaultUnsysCanvasSpatialFeatures(): UnsysCanvasSpatialFeatureState {
  return Object.fromEntries(UNSYS_CANVAS_SPATIAL_FEATURE_IDS.map((id) => [id, true])) as UnsysCanvasSpatialFeatureState;
}

export function resolveUnsysCanvasSpatialFeatures(
  host?: UnsysCanvasSpatialFeatures | null,
  user?: UnsysCanvasSpatialFeatures | null,
): UnsysCanvasSpatialFeatureState {
  const next = defaultUnsysCanvasSpatialFeatures();
  for (const id of UNSYS_CANVAS_SPATIAL_FEATURE_IDS) {
    if (host?.[id] === false) {
      next[id] = false;
      continue;
    }
    if (typeof user?.[id] === "boolean") {
      next[id] = user[id]!;
      continue;
    }
    if (host?.[id] === true) next[id] = true;
  }
  return next;
}

export function unsysCanvasSpatialHostLocked(
  host?: UnsysCanvasSpatialFeatures | null,
): Partial<Record<UnsysCanvasSpatialFeatureId, true>> {
  const locked: Partial<Record<UnsysCanvasSpatialFeatureId, true>> = {};
  for (const id of UNSYS_CANVAS_SPATIAL_FEATURE_IDS) {
    if (host?.[id] === false) locked[id] = true;
  }
  return locked;
}

export function unsysCanvasSpatialFeaturesStorageKey(boardId: string | null | undefined): string {
  return `unsys-canvas-spatial-features:${String(boardId || "board")}`;
}

export function readUnsysCanvasSpatialFeaturePrefs(boardId: string | null | undefined): UnsysCanvasSpatialFeatures {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(unsysCanvasSpatialFeaturesStorageKey(boardId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as UnsysCanvasSpatialFeatures;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeUnsysCanvasSpatialFeaturePrefs(
  boardId: string | null | undefined,
  prefs: UnsysCanvasSpatialFeatures,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(unsysCanvasSpatialFeaturesStorageKey(boardId), JSON.stringify(prefs));
  } catch {
    /* ignore quota */
  }
}
