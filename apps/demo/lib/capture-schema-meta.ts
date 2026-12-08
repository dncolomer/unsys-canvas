import {
  parseUnsysCanvasCaptureSchemaJson,
  type UnsysCanvasCaptureSchemaMeta,
} from "unsys-canvas/core";
import type { UnsysCanvasCapturePrefs } from "@/lib/ai/local-settings";

export function capturePrefsToSchemaMeta(prefs: UnsysCanvasCapturePrefs): UnsysCanvasCaptureSchemaMeta {
  if (prefs.schemaMode === "catalog") {
    return {
      mode: "catalog",
      catalog: prefs.catalogId ? { id: prefs.catalogId, name: prefs.catalogName || prefs.catalogId } : null,
      problem: prefs.problemId ? { id: prefs.problemId, title: prefs.problemTitle || prefs.problemId } : null,
      custom: null,
      extraFields: { ...prefs.extraFields },
    };
  }
  if (prefs.schemaMode === "custom") {
    const parsed = parseUnsysCanvasCaptureSchemaJson(prefs.customSchemaJson || "{}");
    return {
      mode: "custom",
      catalog: null,
      problem: null,
      custom: parsed.ok && parsed.schema
        ? {
            name: parsed.schema.name,
            version: parsed.schema.version,
            includeEventTypes: parsed.schema.includeEventTypes,
            excludeEventTypes: parsed.schema.excludeEventTypes,
            fields: parsed.schema.fields,
          }
        : { name: "Custom schema" },
      extraFields: { ...prefs.extraFields },
    };
  }
  return {
    mode: "none",
    catalog: null,
    problem: null,
    custom: null,
    extraFields: { ...prefs.extraFields },
  };
}
