/** Ctrl/Cmd+Shift+D — not plain D (diamond) or Ctrl/Cmd+D (duplicate / bookmark). */
export function isUnsysCanvasCaptureLogShortcut(
  event: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): boolean {
  const key = String(event.key || "").toLowerCase();
  const isD = key === "d" || event.code === "KeyD";
  if (!isD) return false;
  if (event.altKey) return false;
  if (!event.shiftKey) return false;
  return Boolean(event.metaKey || event.ctrlKey);
}

export function isUnsysCanvasCaptureLogSlash(text: string | null | undefined): boolean {
  return /^\/log\b/i.test(String(text || "").trim());
}

export function shouldHandleCaptureLogShortcut(
  event: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
  _target?: unknown,
): boolean {
  return isUnsysCanvasCaptureLogShortcut(event);
}
