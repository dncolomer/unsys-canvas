export type CaptureCatalogProblem = {
  id: string;
  title: string;
};

export type CaptureCatalog = {
  id: string;
  name: string;
  problems: CaptureCatalogProblem[];
};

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
        error: "Could not load the Uncertain Systems catalog. Using None (raw events only).",
      };
    }
    const json = (await res.json()) as unknown;
    const catalogs = parseCaptureCatalogIndex(json);
    if (!catalogs.length) {
      return {
        catalogs: [],
        error: "The catalog list was empty. Using None (raw events only).",
      };
    }
    return { catalogs, error: null };
  } catch {
    return {
      catalogs: [],
      error: "Could not load the Uncertain Systems catalog. Using None (raw events only).",
    };
  }
}
