const SECRET_KEY =
  /^(.*)?(api[_-]?key|authorization|password|secret|token|x-ai-api-key|xai[_-]?api[_-]?key)(.*)?$/i;
const SECRET_VALUE = /\b(xai-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{8,}|Bearer\s+\S+)/g;

export function looksLikeSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

export function stripCaptureSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(SECRET_VALUE, "[redacted]");
  }
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(stripCaptureSecrets);
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (looksLikeSecretKey(key)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = stripCaptureSecrets(nested);
  }
  return out;
}

export function stripCaptureEventPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripCaptureSecrets(payload);
  if (!cleaned || typeof cleaned !== "object" || Array.isArray(cleaned)) return {};
  return cleaned as Record<string, unknown>;
}
