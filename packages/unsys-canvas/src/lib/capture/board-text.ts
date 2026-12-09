export function unsysCanvasProblemAsSeen(scene: unknown): string {
  if (!scene || typeof scene !== "object") return "";
  const elements = (scene as { elements?: unknown }).elements;
  if (!Array.isArray(elements)) return "";
  const lines: string[] = [];
  for (const item of elements) {
    if (!item || typeof item !== "object") continue;
    const el = item as { type?: unknown; isDeleted?: unknown; text?: unknown; originalText?: unknown };
    if (el.isDeleted) continue;
    const text = String(el.originalText || el.text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (text) lines.push(text);
  }
  return lines.join("\n");
}
