import { describe, expect, it } from "vitest";
import { readRepo } from "../helpers/surface-source";
import {
  DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL,
  DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
  readUnsysCanvasCapturePrefs,
  writeUnsysCanvasCapturePrefs,
} from "@/lib/ai/local-settings";
import {
  FALLBACK_UNSYS_CAPTURE_CATALOGS,
  fetchCaptureCatalogs,
  nextCapturePrefsForCatalogs,
  parseCaptureCatalogIndex,
  resolveCaptureCatalogResult,
} from "@/lib/capture-catalog";
import { capturePrefsToSchemaMeta } from "@/lib/capture-schema-meta";

describe("demo data capture settings", () => {
  it("defaults the catalog URL and keeps Uncertain Systems wording", () => {
    expect(DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL).toBe("https://catalog.uncertain.systems/v1/catalogs.json");
    const settings = readRepo("components/unsys-canvas-data-capture.tsx");
    expect(settings).toContain("Data capture");
    expect(settings).toContain("Uncertain Systems catalog");
    expect(settings).toContain("None (raw events only)");
    expect(settings).toContain("What should a schema look like?");
    expect(settings).toContain("nextCapturePrefsForCatalogs");
    expect(settings).not.toMatch(/schemaMode:\s*"none"/);
    expect(settings).not.toMatch(/openLesson|openlesson/i);
    const thinking = readRepo("components/unsys-canvas-settings.tsx");
    expect(thinking).toContain("UnsysCanvasThinkingModePicker");
    expect(thinking).toContain("availableThinkingModes");
    expect(thinking).toContain("showThinkingModeSwitcher");
    expect(thinking).not.toMatch(/—/);
    expect(settings).not.toMatch(/skill|scoring|profiling|landed|full privacy|anonymous/i);
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("capture=");
    expect(app).toContain("DEFAULT_MODEL");
    expect(app).toContain("UNSYS_CANVAS_THINKING_MODE_IDS");
    expect(app).toContain("showThinkingModeSwitcher");
  });

  it("parses a catalog index without using it for capture", () => {
    const catalogs = parseCaptureCatalogIndex({
      catalogs: [{ id: "c1", name: "Mechanics", problems: [{ id: "p1", title: "Atwood" }] }],
    });
    expect(catalogs[0]?.problems[0]?.title).toBe("Atwood");
    const meta = capturePrefsToSchemaMeta({
      ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
      schemaMode: "catalog",
      catalogId: "c1",
      catalogName: "Mechanics",
      problemId: "p1",
      problemTitle: "Atwood",
    });
    expect(meta.mode).toBe("catalog");
    expect(meta.catalog?.name).toBe("Mechanics");
  });

  it("keeps Uncertain Systems catalog selected when the live index fails", async () => {
    const failed = await fetchCaptureCatalogs("https://example.invalid/catalogs.json", async () => {
      throw new Error("network");
    });
    expect(failed.catalogs).toEqual([]);
    const resolved = resolveCaptureCatalogResult(failed);
    expect(resolved.catalogs).toEqual(FALLBACK_UNSYS_CAPTURE_CATALOGS);
    const next = nextCapturePrefsForCatalogs(
      {
        ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
        enabled: true,
        schemaMode: "catalog",
      },
      resolved.catalogs,
    );
    expect(next?.schemaMode).toBe("catalog");
    expect(next?.catalogId).toBe("uncertain-systems");
    expect(next?.catalogName).toBe("Uncertain Systems");
    expect(capturePrefsToSchemaMeta(next!).catalog?.name).toBe("Uncertain Systems");
  });

  it("does not reset a chosen live catalog or a custom schema", () => {
    const live = [{ id: "pow", name: "Proof of work", problems: [{ id: "p1", title: "Atwood" }] }];
    const chosen = nextCapturePrefsForCatalogs(
      {
        ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
        schemaMode: "catalog",
        catalogId: "pow",
        catalogName: "Proof of work",
        problemId: "p1",
        problemTitle: "Atwood",
      },
      live,
    );
    expect(chosen).toBeNull();

    const custom = {
      ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
      schemaMode: "custom" as const,
      customSchemaJson: '{"schemaVersion":1,"name":"Lab"}',
    };
    expect(nextCapturePrefsForCatalogs(custom, live)).toBeNull();
    expect(capturePrefsToSchemaMeta(custom).mode).toBe("custom");
  });

  it("persists catalog selection through localStorage like a reload", () => {
    const memory = new Map<string, string>();
    (globalThis as { window?: { localStorage: Storage } }).window = {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => {
          memory.set(key, value);
        },
        removeItem: (key: string) => {
          memory.delete(key);
        },
        clear: () => memory.clear(),
        key: () => null,
        get length() {
          return memory.size;
        },
      } as Storage,
    };
    writeUnsysCanvasCapturePrefs({
      ...DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS,
      enabled: true,
      schemaMode: "catalog",
      catalogId: "uncertain-systems",
      catalogName: "Uncertain Systems",
    });
    const reloaded = readUnsysCanvasCapturePrefs();
    expect(reloaded.enabled).toBe(true);
    expect(reloaded.schemaMode).toBe("catalog");
    expect(reloaded.catalogId).toBe("uncertain-systems");
    expect(reloaded.catalogName).toBe("Uncertain Systems");
  });
});
