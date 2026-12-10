export type CaptureCatalogProblem = {
  id: string;
  title: string;
};

export type CaptureCatalog = {
  id: string;
  name: string;
  problems: CaptureCatalogProblem[];
};

/** Offline proof-of-work catalog used when the live index cannot be loaded. */
export const FALLBACK_UNSYS_CAPTURE_CATALOGS: CaptureCatalog[] = [
  {
    id: "uncertain-systems",
    name: "Uncertain Systems",
    problems: [],
  },
];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function problemsOf(raw: unknown): CaptureCatalogProblem[] {
  if (!Array.isArray(raw)) return [];
  const out: CaptureCatalogProblem[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) continue;
    const id = String(rec.id || rec.slug || "").trim();
    const title = String(rec.title || rec.name || rec.prompt || id).trim();
    if (!id) continue;
    out.push({ id, title });
  }
  return out;
}

function catalogOf(raw: unknown): CaptureCatalog | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = String(rec.id || rec.slug || rec.name || "").trim();
  const name = String(rec.name || rec.title || id).trim();
  if (!id && !name) return null;
  return {
    id: id || name,
    name: name || id,
    problems: problemsOf(rec.problems || rec.items),
  };
}

export function parseCaptureCatalogIndex(raw: unknown): CaptureCatalog[] {
  if (Array.isArray(raw)) {
    return raw.map(catalogOf).filter((row): row is CaptureCatalog => Boolean(row));
  }
  const rec = asRecord(raw);
  if (!rec) return [];
  const list = rec.catalogs ?? rec.items ?? rec.proofOfWork;
  if (Array.isArray(list)) {
    return list.map(catalogOf).filter((row): row is CaptureCatalog => Boolean(row));
  }
  const single = catalogOf(raw);
  return single ? [single] : [];
}

export async function fetchCaptureCatalogs(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ catalogs: CaptureCatalog[]; error: string | null }> {
  try {
    const res = await fetchImpl(url, { method: "GET" });
    if (!res.ok) {
      return {
        catalogs: [],
        error: "Could not load the live Uncertain Systems catalog list. Using the built-in catalog.",
      };
    }
    const json = (await res.json()) as unknown;
    const catalogs = parseCaptureCatalogIndex(json);
    if (!catalogs.length) {
      return {
        catalogs: [],
        error: "The catalog list was empty. Using the built-in Uncertain Systems catalog.",
      };
    }
    return { catalogs, error: null };
  } catch {
    return {
      catalogs: [],
      error: "Could not load the live Uncertain Systems catalog list. Using the built-in catalog.",
    };
  }
}

export function resolveCaptureCatalogResult(result: {
  catalogs: CaptureCatalog[];
  error: string | null;
}): { catalogs: CaptureCatalog[]; error: string | null } {
  if (result.catalogs.length) return { catalogs: result.catalogs, error: null };
  return { catalogs: FALLBACK_UNSYS_CAPTURE_CATALOGS, error: result.error };
}

export function catalogsWithSelection(
  catalogs: CaptureCatalog[],
  catalogId: string,
  catalogName: string,
): CaptureCatalog[] {
  const id = catalogId.trim();
  if (!id || catalogs.some((row) => row.id === id)) return catalogs;
  return [{ id, name: catalogName.trim() || id, problems: [] }, ...catalogs];
}

type CatalogPrefsSlice = {
  schemaMode: "none" | "catalog" | "custom";
  catalogId: string;
  catalogName: string;
  problemId: string;
  problemTitle: string;
};

/** Keep a catalog mode choice. Never snap schemaMode back to none. */
export function nextCapturePrefsForCatalogs<T extends CatalogPrefsSlice>(
  prefs: T,
  catalogs: CaptureCatalog[],
): T | null {
  if (prefs.schemaMode !== "catalog") return null;
  const listed = catalogsWithSelection(catalogs, prefs.catalogId, prefs.catalogName);
  const selected = listed.find((row) => row.id === prefs.catalogId);
  if (selected) {
    if (selected.name === prefs.catalogName) return null;
    return { ...prefs, catalogName: selected.name };
  }
  const first = listed[0];
  if (!first) return null;
  return {
    ...prefs,
    catalogId: first.id,
    catalogName: first.name,
    problemId: "",
    problemTitle: "",
  };
}
