import type { UnsysCanvasCaptureField, UnsysCanvasCaptureSchemaDoc } from "@/lib/capture/types";

export type UnsysCanvasCaptureSchemaIssue = {
  path: string;
  message: string;
};

const FIELD_ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const KINDS = new Set(["text", "select", "tags"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function stringList(value: unknown, path: string, issues: UnsysCanvasCaptureSchemaIssue[]): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    issues.push({ path, message: "Must be an array of strings." });
    return undefined;
  }
  const out: string[] = [];
  value.forEach((item, index) => {
    if (typeof item !== "string" || !item.trim()) {
      issues.push({ path: `${path}/${index}`, message: "Must be a non-empty string." });
      return;
    }
    out.push(item.trim());
  });
  return out;
}

function parseField(raw: unknown, path: string, issues: UnsysCanvasCaptureSchemaIssue[]): UnsysCanvasCaptureField | null {
  const rec = asRecord(raw);
  if (!rec) {
    issues.push({ path, message: "Each field must be an object." });
    return null;
  }
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  if (!FIELD_ID.test(id)) {
    issues.push({ path: `${path}/id`, message: "Use a letter followed by letters, digits, _ or -." });
  }
  const label = typeof rec.label === "string" ? rec.label.trim() : "";
  if (!label) issues.push({ path: `${path}/label`, message: "Label is required." });
  const kind = typeof rec.kind === "string" ? rec.kind : "";
  if (!KINDS.has(kind)) issues.push({ path: `${path}/kind`, message: "kind must be text, select, or tags." });
  const options = stringList(rec.options, `${path}/options`, issues);
  if (kind === "select" && (!options || options.length === 0)) {
    issues.push({ path: `${path}/options`, message: "select fields need at least one option." });
  }
  if (issues.some((issue) => issue.path.startsWith(path))) return null;
  return {
    id,
    label,
    kind: kind as UnsysCanvasCaptureField["kind"],
    required: rec.required === true,
    options,
  };
}

export function validateUnsysCanvasCaptureSchema(raw: unknown): {
  ok: boolean;
  schema: UnsysCanvasCaptureSchemaDoc | null;
  issues: UnsysCanvasCaptureSchemaIssue[];
} {
  const issues: UnsysCanvasCaptureSchemaIssue[] = [];
  const rec = asRecord(raw);
  if (!rec) {
    return { ok: false, schema: null, issues: [{ path: "/", message: "Schema must be a JSON object." }] };
  }
  if (rec.schemaVersion !== 1) {
    issues.push({ path: "/schemaVersion", message: "schemaVersion must be 1." });
  }
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  if (!name) issues.push({ path: "/name", message: "name is required." });
  if (name.length > 120) issues.push({ path: "/name", message: "name is too long." });
  const version = typeof rec.version === "string" ? rec.version.trim() : undefined;
  const description = typeof rec.description === "string" ? rec.description : undefined;
  const includeEventTypes = stringList(rec.includeEventTypes, "/includeEventTypes", issues);
  const excludeEventTypes = stringList(rec.excludeEventTypes, "/excludeEventTypes", issues);
  let fields: UnsysCanvasCaptureField[] | undefined;
  if (rec.fields !== undefined) {
    if (!Array.isArray(rec.fields)) {
      issues.push({ path: "/fields", message: "fields must be an array." });
    } else {
      fields = [];
      rec.fields.forEach((item, index) => {
        const field = parseField(item, `/fields/${index}`, issues);
        if (field) fields!.push(field);
      });
    }
  }
  if (issues.length) return { ok: false, schema: null, issues };
  const schema: UnsysCanvasCaptureSchemaDoc = {
    schemaVersion: 1,
    name,
    version: version || undefined,
    description,
    includeEventTypes,
    excludeEventTypes,
    fields,
  };
  return { ok: true, schema, issues: [] };
}

export function parseUnsysCanvasCaptureSchemaJson(text: string): {
  ok: boolean;
  schema: UnsysCanvasCaptureSchemaDoc | null;
  issues: UnsysCanvasCaptureSchemaIssue[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, schema: null, issues: [{ path: "/", message: "File is not valid JSON." }] };
  }
  return validateUnsysCanvasCaptureSchema(parsed);
}
