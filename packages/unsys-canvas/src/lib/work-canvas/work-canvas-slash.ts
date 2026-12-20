/**
 * Slash-command catalog for the bottom prompt: built-in commands plus spatial tools.
 */
import {
  resolveUnsysCanvasSpatialFeatures,
  type UnsysCanvasSpatialFeatureId,
  type UnsysCanvasSpatialFeatureState,
  type UnsysCanvasSpatialFeatures,
} from "@/lib/work-canvas/work-canvas-spatial-features";

type SlashHostCommand = {
  id: string;
  label: string;
  tooltip?: string;
  slash?: string;
  needsSelection?: boolean;
  catalog?: boolean;
};

export type UnsysCanvasSlashKind = "selection" | "tool";

export type UnsysCanvasSlashEntry = {
  id: string;
  slash: string;
  aliases: string[];
  label: string;
  description: string;
  kind: UnsysCanvasSlashKind;
  feature?: UnsysCanvasSpatialFeatureId | null;
};

const BUILTIN_SLASH: UnsysCanvasSlashEntry[] = [
  {
    id: "simplify",
    slash: "simplify",
    aliases: ["simplify"],
    label: "Simplify",
    description: "Shorter rewrite beside the selection.",
    kind: "selection",
  },
  {
    id: "breakdown",
    slash: "subdivide",
    aliases: ["subdivide", "breakdown"],
    label: "Subdivide",
    description: "Fan the selection into smaller nodes.",
    kind: "selection",
  },
  {
    id: "concepts",
    slash: "concepts",
    aliases: ["concepts"],
    label: "Concepts",
    description: "Fan named concepts from the selection.",
    kind: "selection",
  },
  {
    id: "draw",
    slash: "run",
    aliases: ["run", "draw", "do"],
    label: "Do/run",
    description: "Work the highlighted problem.",
    kind: "selection",
  },
  {
    id: "check",
    slash: "check",
    aliases: ["check"],
    label: "Check",
    description: "Check the selected claim.",
    kind: "selection",
  },
  {
    id: "refactor",
    slash: "refactor",
    aliases: ["refactor"],
    label: "Refactor",
    description: "Replace the selection with a clearer rewrite.",
    kind: "selection",
  },
  {
    id: "pretty",
    slash: "pretty",
    aliases: ["pretty"],
    label: "Pretty",
    description: "Tidy layout beside the selection.",
    kind: "selection",
  },
  {
    id: "connect",
    slash: "connect",
    aliases: ["connect"],
    label: "Connect",
    description: "Say how two selected pieces relate.",
    kind: "selection",
  },
  {
    id: "focus-latest",
    slash: "focus",
    aliases: ["focus", "latest"],
    label: "Latest",
    description: "Show only the latest generated reply.",
    kind: "tool",
  },
];

const SPATIAL_SLASH: UnsysCanvasSlashEntry[] = [
  {
    id: "poke",
    slash: "stress-test",
    aliases: ["stress-test", "poke", "stress"],
    label: "Stress-test",
    description: "Pin edge cases on the selected claim.",
    kind: "selection",
    feature: "poke",
  },
  {
    id: "lens-first-principles",
    slash: "first-principles",
    aliases: ["first-principles", "first", "principles"],
    label: "First principles",
    description: "Read the selection from primitives.",
    kind: "selection",
    feature: "lens-first-principles",
  },
  {
    id: "lens-steelman",
    slash: "steelman",
    aliases: ["steelman"],
    label: "Steelman",
    description: "Strongest opposing reading.",
    kind: "selection",
    feature: "lens-steelman",
  },
  {
    id: "lens-falsify",
    slash: "falsify",
    aliases: ["falsify"],
    label: "Falsify",
    description: "What would force a rewrite.",
    kind: "selection",
    feature: "lens-falsify",
  },
  {
    id: "lens-example",
    slash: "example",
    aliases: ["example"],
    label: "Example",
    description: "One small worked example.",
    kind: "selection",
    feature: "lens-example",
  },
  {
    id: "crystallize",
    slash: "crystallize",
    aliases: ["crystallize"],
    label: "Crystallize",
    description: "Collapse the cluster into one anchor.",
    kind: "selection",
    feature: "crystallize",
  },
  {
    id: "unpack",
    slash: "unpack",
    aliases: ["unpack"],
    label: "Unpack",
    description: "Explode a dense note into sub-claims.",
    kind: "selection",
    feature: "unpack",
  },
  {
    id: "fork-ghosts",
    slash: "fork",
    aliases: ["fork"],
    label: "Fork",
    description: "Two or three ghost continuations.",
    kind: "selection",
    feature: "fork-ghosts",
  },
  {
    id: "distill-seed",
    slash: "seed",
    aliases: ["seed"],
    label: "Seed",
    description: "Copy a next-session summary.",
    kind: "selection",
    feature: "distill-seed",
  },
  {
    id: "region",
    slash: "region",
    aliases: ["region", "lasso"],
    label: "Region",
    description: "Drag a box to lock a sticky scope.",
    kind: "tool",
    feature: "region",
  },
  {
    id: "radar",
    slash: "radar",
    aliases: ["radar"],
    label: "Radar",
    description: "Toggle tension pins on the board.",
    kind: "tool",
    feature: "radar",
  },
  {
    id: "tethers",
    slash: "tethers",
    aliases: ["tethers"],
    label: "Tethers",
    description: "Toggle faint links to related marks.",
    kind: "tool",
    feature: "tethers",
  },
  {
    id: "math",
    slash: "math",
    aliases: ["math"],
    label: "Math",
    description: "Quick math from plain language or an expression.",
    kind: "tool",
    feature: "math",
  },
  {
    id: "inspect",
    slash: "inspect",
    aliases: ["inspect", "mermaid"],
    label: "Inspect",
    description: "Show the Mermaid graph sent with prompts.",
    kind: "tool",
    feature: "inspect",
  },
  {
    id: "bookmarks",
    slash: "bookmarks",
    aliases: ["bookmarks", "bookmark"],
    label: "Bookmarks",
    description: "Named region bookmarks.",
    kind: "tool",
    feature: "bookmarks",
  },
  {
    id: "accept-ghosts",
    slash: "accept-ghosts",
    aliases: ["accept-ghosts", "accept"],
    label: "Accept ghosts",
    description: "Keep dashed AI notes as ordinary marks.",
    kind: "tool",
    feature: "ghosts",
  },
  {
    id: "dismiss-ghosts",
    slash: "dismiss-ghosts",
    aliases: ["dismiss-ghosts", "dismiss"],
    label: "Dismiss ghosts",
    description: "Remove dashed AI proposals.",
    kind: "tool",
    feature: "ghosts",
  },
];

export const UNSYS_CANVAS_SPATIAL_TOOL_IDS = new Set(
  SPATIAL_SLASH.filter((row) => row.kind === "tool").map((row) => row.id),
);

function extraSlash(command: SlashHostCommand): UnsysCanvasSlashEntry {
  const slash = String(command.slash || command.id)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  return {
    id: command.id,
    slash,
    aliases: [slash, command.id, command.label.toLowerCase().replace(/\s+/g, "-")],
    label: command.label,
    description: command.tooltip || command.label,
    kind: command.needsSelection ? "selection" : "tool",
  };
}

function namesOf(entry: UnsysCanvasSlashEntry): string[] {
  return [entry.slash, entry.id, ...entry.aliases, entry.label.toLowerCase().replace(/\s+/g, "-")].map((name) =>
    name.toLowerCase(),
  );
}

export function unsysCanvasSlashCatalog(options?: {
  extras?: readonly SlashHostCommand[] | null;
  features?: UnsysCanvasSpatialFeatureState | UnsysCanvasSpatialFeatures | null;
}): UnsysCanvasSlashEntry[] {
  const features = resolveUnsysCanvasSpatialFeatures(options?.features ?? null);
  const extras = (options?.extras ?? []).filter((command) => command?.id && command.catalog !== false);
  const extraIds = new Set(extras.map((command) => command.id));
  const builtin = BUILTIN_SLASH.filter((row) => !extraIds.has(row.id));
  const spatial = SPATIAL_SLASH.filter((row) => !row.feature || features[row.feature]);
  const extraRows = extras.map(extraSlash);
  return [...spatial, ...builtin, ...extraRows];
}

export function filterUnsysCanvasSlashEntries(
  query: string | null | undefined,
  catalog: readonly UnsysCanvasSlashEntry[],
): UnsysCanvasSlashEntry[] {
  const q = String(query || "")
    .trim()
    .toLowerCase()
    .replace(/^\//, "");
  if (!q) return [...catalog];
  const prefix = catalog.filter((entry) => namesOf(entry).some((name) => name.startsWith(q)));
  if (prefix.length) return prefix;
  return catalog.filter((entry) => {
    const hay = [...namesOf(entry), entry.description.toLowerCase()];
    return hay.some((name) => name.includes(q));
  });
}

export function parseUnsysCanvasSlashInput(
  raw: string | null | undefined,
  catalog: readonly UnsysCanvasSlashEntry[] = unsysCanvasSlashCatalog(),
): {
  slash: boolean;
  query: string;
  rest: string;
  exactId: string | null;
  entry: UnsysCanvasSlashEntry | null;
  suggestions: UnsysCanvasSlashEntry[];
} {
  const trimmed = String(raw ?? "");
  const leading = trimmed.trimStart();
  if (!leading.startsWith("/")) {
    return { slash: false, query: "", rest: trimmed.trim(), exactId: null, entry: null, suggestions: [] };
  }
  const body = leading.slice(1);
  const space = body.search(/\s/);
  const query = (space === -1 ? body : body.slice(0, space)).toLowerCase();
  const rest = space === -1 ? "" : body.slice(space + 1).trim();
  const suggestions = filterUnsysCanvasSlashEntries(query, catalog);
  const exact =
    catalog.find((entry) => namesOf(entry).includes(query)) ??
    (query && suggestions.length === 1 ? suggestions[0] : null);
  return {
    slash: true,
    query,
    rest,
    exactId: exact?.id ?? null,
    entry: exact ?? null,
    suggestions,
  };
}

export function completeUnsysCanvasSlashDraft(text: string, entry: UnsysCanvasSlashEntry): string {
  const parsed = parseUnsysCanvasSlashInput(text, [entry, ...unsysCanvasSlashCatalog()]);
  const rest = parsed.rest;
  return rest ? `/${entry.slash} ${rest}` : `/${entry.slash} `;
}
