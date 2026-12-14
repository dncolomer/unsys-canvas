import type { UnsysCanvasExtendedCommandDef, UnsysCanvasFieldSpec } from "@/lib/extended-commands/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function boundsMessage(min: number | undefined, max: number | undefined): string {
  if (min != null && max != null) return `must be between ${min} and ${max}`;
  if (min != null) return `must be at least ${min}`;
  if (max != null) return `must be at most ${max}`;
  return "is out of range";
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function defaultUnsysCanvasFieldValue(field: UnsysCanvasFieldSpec): unknown {
  if (field.default !== undefined) return field.default;
  if (field.type === "toggle") return false;
  if (field.type === "rows") return [];
  if (field.type === "choice") return field.options?.[0]?.value ?? "";
  if (field.type === "number") return field.min ?? "";
  return "";
}

export function defaultUnsysCanvasCommandInputs(
  command: UnsysCanvasExtendedCommandDef,
): Record<string, unknown> {
  const inputs: Record<string, unknown> = {};
  for (const field of command.inputs) {
    inputs[field.name] = defaultUnsysCanvasFieldValue(field);
  }
  return inputs;
}

export function validateUnsysCanvasField(
  field: UnsysCanvasFieldSpec,
  value: unknown,
): string | null {
  const empty =
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);

  if (empty) {
    return field.required ? "is required" : null;
  }

  if (field.type === "text") {
    if (typeof value !== "string") return "must be text";
    if (field.min != null && value.length < field.min) return boundsMessage(field.min, field.max);
    if (field.max != null && value.length > field.max) return boundsMessage(field.min, field.max);
    return null;
  }

  if (field.type === "number") {
    const n = asNumber(value);
    if (n == null) return "must be a number";
    if (field.min != null && n < field.min) return boundsMessage(field.min, field.max);
    if (field.max != null && n > field.max) return boundsMessage(field.min, field.max);
    return null;
  }

  if (field.type === "toggle") {
    if (typeof value !== "boolean") return "must be true or false";
    return null;
  }

  if (field.type === "choice") {
    const allowed = new Set((field.options ?? []).map((opt) => opt.value));
    if (typeof value !== "string" || !allowed.has(value)) {
      return "must be one of the listed choices";
    }
    return null;
  }

  if (field.type === "rows") {
    if (!Array.isArray(value)) return "must be a list";
    const columns = field.columns ?? [];
    for (let i = 0; i < value.length; i += 1) {
      const row = value[i];
      if (!isRecord(row)) return `row ${i + 1} is invalid`;
      for (const column of columns) {
        const err = validateUnsysCanvasField(column, row[column.name]);
        if (err) return `row ${i + 1} ${column.label}: ${err}`;
      }
    }
    return null;
  }

  return null;
}

export function coerceUnsysCanvasFieldValue(field: UnsysCanvasFieldSpec, value: unknown): unknown {
  if (field.type === "number") {
    if (value === "" || value === undefined || value === null) return value;
    const n = asNumber(value);
    return n == null ? value : n;
  }
  if (field.type === "toggle") return Boolean(value);
  return value;
}

export function validateUnsysCanvasCommandInputs(
  command: UnsysCanvasExtendedCommandDef,
  inputs: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of command.inputs) {
    const coerced = coerceUnsysCanvasFieldValue(field, inputs[field.name]);
    const err = validateUnsysCanvasField(field, coerced);
    if (err) errors[field.name] = err;
  }
  return errors;
}

export function coerceUnsysCanvasCommandInputs(
  command: UnsysCanvasExtendedCommandDef,
  inputs: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...inputs };
  for (const field of command.inputs) {
    next[field.name] = coerceUnsysCanvasFieldValue(field, inputs[field.name]);
  }
  return next;
}
