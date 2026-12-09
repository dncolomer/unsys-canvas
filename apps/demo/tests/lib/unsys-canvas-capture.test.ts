import { describe, expect, it } from "vitest";
import { readRepo } from "../helpers/surface-source";
import { DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL } from "@/lib/ai/local-settings";
import { parseCaptureCatalogIndex } from "@/lib/capture-catalog";
import { capturePrefsToSchemaMeta } from "@/lib/capture-schema-meta";
import { DEFAULT_UNSYS_CANVAS_CAPTURE_PREFS } from "@/lib/ai/local-settings";

describe("demo data capture settings", () => {
  it("defaults the catalog URL and keeps Uncertain Systems wording", () => {
    expect(DEFAULT_UNSYS_CANVAS_CAPTURE_CATALOG_URL).toBe("https://catalog.uncertain.systems/v1/catalogs.json");
    const settings = readRepo("components/unsys-canvas-data-capture.tsx");
    expect(settings).toContain("Data capture");
    expect(settings).toContain("Uncertain Systems catalog");
    expect(settings).toContain("None (raw events only)");
    expect(settings).toContain("What should a schema look like?");
    expect(settings).not.toMatch(/openLesson|openlesson/i);
    expect(settings).not.toMatch(/skill|scoring|profiling|landed|full privacy|anonymous/i);
    const app = readRepo("components/unsys-canvas-app.tsx");
    expect(app).toContain("capture=");
    expect(app).toContain("DEFAULT_MODEL");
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
});
