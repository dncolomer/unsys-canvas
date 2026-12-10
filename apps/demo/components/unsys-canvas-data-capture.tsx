"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  UNSYS_CANVAS_CAPTURE_DOCS_URL,
  buildCaptureBundleExport,
  formatCaptureByteSize,
  parseUnsysCanvasCaptureSchemaJson,
  zipStoreFiles,
  type UnsysCanvasCaptureSessionSummary,
} from "unsys-canvas/core";
import {
  DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL,
  type UnsysCanvasCapturePrefs,
} from "@/lib/ai/local-settings";
import {
  catalogsWithSelection,
  fetchCaptureCatalogs,
  nextCapturePrefsForCatalogs,
  resolveCaptureCatalogResult,
  type CaptureCatalog,
} from "@/lib/capture-catalog";
import { demoCaptureStore } from "@/lib/demo-capture-store";

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function UnsysCanvasDataCaptureSettings({
  prefs,
  onPrefsChange,
}: {
  prefs: UnsysCanvasCapturePrefs;
  onPrefsChange: (next: UnsysCanvasCapturePrefs) => void;
}) {
  const [catalogs, setCatalogs] = useState<CaptureCatalog[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [sessions, setSessions] = useState<UnsysCanvasCaptureSessionSummary[]>([]);
  const [schemaIssues, setSchemaIssues] = useState<{ path: string; message: string }[]>([]);
  const store = demoCaptureStore();
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const refreshSessions = useCallback(async () => {
    setSessions(await store.list());
  }, [store]);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions, prefs.enabled]);

  useEffect(() => {
    if (prefs.schemaMode !== "catalog") return;
    let cancelled = false;
    setCatalogLoading(true);
    void fetchCaptureCatalogs(DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL).then((result) => {
      if (cancelled) return;
      setCatalogLoading(false);
      const resolved = resolveCaptureCatalogResult(result);
      setCatalogError(resolved.error);
      setCatalogs(resolved.catalogs);
      const next = nextCapturePrefsForCatalogs(prefsRef.current, resolved.catalogs);
      if (next) onPrefsChange(next);
    });
    return () => {
      cancelled = true;
    };
    // Intentionally only when switching into catalog mode. Latest prefs via prefsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.schemaMode]);

  const customParsed = useMemo(
    () => (prefs.customSchemaJson ? parseUnsysCanvasCaptureSchemaJson(prefs.customSchemaJson) : null),
    [prefs.customSchemaJson],
  );
  const customFields = customParsed?.ok ? customParsed.schema?.fields ?? [] : [];

  const listedCatalogs = catalogsWithSelection(catalogs, prefs.catalogId, prefs.catalogName);
  const selectedCatalog = listedCatalogs.find((row) => row.id === prefs.catalogId) ?? null;

  return (
    <div data-unsys-canvas-data-capture className="flex flex-col gap-2 border-t border-white/20 pt-2">
      <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white/80">
        Data capture
      </h3>
      <p className="font-mono text-[10px] leading-snug text-white/50">
        Record this board session in this browser. Nothing is sent. You can download the log later.
      </p>
      <label className="flex items-center gap-2 font-mono text-[11px] text-white/80">
        <input
          type="checkbox"
          name="captureEnabled"
          data-unsys-canvas-capture-enabled
          checked={prefs.enabled}
          onChange={(event) => onPrefsChange({ ...prefs, enabled: event.target.checked })}
        />
        Capture work in this browser
      </label>
      <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
        Session label (optional)
        <input
          type="text"
          name="captureLabel"
          value={prefs.label}
          onChange={(event) => onPrefsChange({ ...prefs, label: event.target.value })}
          className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
        />
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="font-mono text-[10px] uppercase tracking-wider text-white/60">Schema</legend>
        {(
          [
            ["none", "None (raw events only)"],
            ["catalog", "Uncertain Systems catalog"],
            ["custom", "Custom schema (upload JSON)"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 font-mono text-[11px] text-white/80">
            <input
              type="radio"
              name="captureSchemaMode"
              data-unsys-canvas-capture-schema={value}
              value={value}
              checked={prefs.schemaMode === value}
              onChange={() => onPrefsChange({ ...prefs, schemaMode: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <a
        href={UNSYS_CANVAS_CAPTURE_DOCS_URL}
        target="_blank"
        rel="noreferrer"
        data-unsys-canvas-capture-schema-docs
        className="font-mono text-[10px] text-white/60 underline decoration-white/30 underline-offset-2 hover:text-white"
      >
        What should a schema look like?
      </a>
      {prefs.schemaMode === "catalog" ? (
        <div className="flex flex-col gap-1">
          {catalogLoading ? (
            <p className="font-mono text-[10px] text-white/50">Loading catalogs…</p>
          ) : null}
          {catalogError ? (
            <p data-unsys-canvas-capture-catalog-error className="font-mono text-[10px] text-red-300">
              {catalogError}
            </p>
          ) : null}
          {listedCatalogs.length ? (
            <>
              <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
                Catalog
                <select
                  data-unsys-canvas-capture-catalog
                  className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
                  value={prefs.catalogId}
                  onChange={(event) => {
                    const next = listedCatalogs.find((row) => row.id === event.target.value);
                    onPrefsChange({
                      ...prefs,
                      catalogId: next?.id ?? "",
                      catalogName: next?.name ?? "",
                      problemId: "",
                      problemTitle: "",
                    });
                  }}
                >
                  <option value="">Choose a catalog</option>
                  {listedCatalogs.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
              {selectedCatalog?.problems.length ? (
                <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
                  Problem (optional)
                  <select
                    className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
                    value={prefs.problemId}
                    onChange={(event) => {
                      const next = selectedCatalog.problems.find((row) => row.id === event.target.value);
                      onPrefsChange({
                        ...prefs,
                        problemId: next?.id ?? "",
                        problemTitle: next?.title ?? "",
                      });
                    }}
                  >
                    <option value="">None</option>
                    {selectedCatalog.problems.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <p className="font-mono text-[10px] leading-snug text-white/45">
                Stored with the session as names only. Capture still records raw events if you skip this.
              </p>
            </>
          ) : null}
        </div>
      ) : null}
      {prefs.schemaMode === "custom" ? (
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
            Upload JSON
            <input
              type="file"
              accept="application/json,.json"
              className="mt-1 block w-full font-mono text-[11px] text-white/80"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void file.text().then((text) => {
                  const parsed = parseUnsysCanvasCaptureSchemaJson(text);
                  setSchemaIssues(parsed.issues);
                  if (parsed.ok) onPrefsChange({ ...prefs, customSchemaJson: text, extraFields: {} });
                });
              }}
            />
          </label>
          {schemaIssues.length ? (
            <ul data-unsys-canvas-capture-schema-errors className="font-mono text-[10px] text-red-300">
              {schemaIssues.map((issue) => (
                <li key={`${issue.path}:${issue.message}`}>
                  {issue.path}: {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
          {customParsed?.ok ? (
            <p className="font-mono text-[10px] text-white/55">
              {customParsed.schema?.name}
              {customParsed.schema?.version ? ` ${customParsed.schema.version}` : ""}
            </p>
          ) : null}
          {customFields.map((field) => (
            <label key={field.id} className="font-mono text-[10px] uppercase tracking-wider text-white/60">
              {field.label}
              {field.kind === "select" ? (
                <select
                  className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
                  value={prefs.extraFields[field.id] ?? ""}
                  onChange={(event) =>
                    onPrefsChange({
                      ...prefs,
                      extraFields: { ...prefs.extraFields, [field.id]: event.target.value },
                    })
                  }
                >
                  <option value="">Choose</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
                  value={prefs.extraFields[field.id] ?? ""}
                  onChange={(event) =>
                    onPrefsChange({
                      ...prefs,
                      extraFields: { ...prefs.extraFields, [field.id]: event.target.value },
                    })
                  }
                />
              )}
            </label>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">
            Sessions
          </h4>
          <button
            type="button"
            className="font-mono text-[10px] uppercase tracking-wider text-white/60 hover:text-white"
            onClick={() => void refreshSessions()}
          >
            Refresh
          </button>
        </div>
        {sessions.length === 0 ? (
          <p className="font-mono text-[10px] text-white/45">No sessions stored in this browser.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sessions.map((session) => (
              <li key={session.sessionId} className="border border-white/20 px-2 py-1.5">
                <p className="font-mono text-[11px] text-white">
                  {session.label || session.sessionId.slice(0, 8)}
                </p>
                <p className="font-mono text-[10px] text-white/50">
                  {new Date(session.startedAt).toLocaleString()} · {session.eventCount} events ·{" "}
                  {formatCaptureByteSize(session.byteSize)}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <button
                    type="button"
                    className="border border-white/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                    onClick={async () => {
                      const full = await store.get(session.sessionId);
                      if (!full) return;
                      downloadBlob(
                        `unsys-canvas-capture-${session.sessionId.slice(0, 8)}.json`,
                        new Blob([JSON.stringify(full, null, 2)], { type: "application/json" }),
                      );
                    }}
                  >
                    Download JSON
                  </button>
                  <button
                    type="button"
                    className="border border-white/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                    onClick={async () => {
                      if (!window.confirm("Delete this captured session from this browser?")) return;
                      await store.remove(session.sessionId);
                      await refreshSessions();
                    }}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {sessions.length ? (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className="border border-white px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
              onClick={async () => {
                const all = await store.all();
                downloadBlob(
                  "unsys-canvas-capture-sessions.json",
                  new Blob([JSON.stringify(buildCaptureBundleExport(all), null, 2)], {
                    type: "application/json",
                  }),
                );
              }}
            >
              Download all (JSON)
            </button>
            <button
              type="button"
              className="border border-white/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
              onClick={async () => {
                const all = await store.all();
                const zip = zipStoreFiles(
                  all.map((session) => ({
                    name: `unsys-canvas-capture-${session.sessionId.slice(0, 8)}.json`,
                    data: new TextEncoder().encode(JSON.stringify(session, null, 2)),
                  })),
                );
                const copy = new Uint8Array(zip.byteLength);
                copy.set(zip);
                downloadBlob(
                  "unsys-canvas-capture-sessions.zip",
                  new Blob([copy.buffer], { type: "application/zip" }),
                );
              }}
            >
              Download all (zip)
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
