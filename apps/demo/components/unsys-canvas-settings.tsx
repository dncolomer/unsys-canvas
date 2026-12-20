"use client";

import { useEffect, useState } from "react";
import {
  UnsysCanvasThinkingModePicker,
  type UnsysCanvasThinkingModeId,
} from "unsys-canvas";
import {
  DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL,
  readUnsysCanvasCapturePrefs,
  readUnsysCanvasCollabRelay,
  readUnsysCanvasLocalSettings,
  writeUnsysCanvasCapturePrefs,
  writeUnsysCanvasCollabRelay,
  writeUnsysCanvasLocalSettings,
  writeUnsysCanvasThinkingMode,
  type UnsysCanvasAppearance,
  type UnsysCanvasCapturePrefs,
  type UnsysCanvasThinkingModeSetting,
} from "@/lib/ai/local-settings";
import { UnsysCanvasDataCaptureSettings } from "@/components/unsys-canvas-data-capture";

export function UnsysCanvasSettings({
  onChange,
  open: openProp,
  onOpenChange,
  appearance = "dark",
  onAppearanceChange,
  thinkingMode = "open-world",
  onThinkingModeChange,
  availableThinkingModes,
  showThinkingModeSwitcher,
}: {
  onChange?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  appearance?: UnsysCanvasAppearance;
  onAppearanceChange?: (appearance: UnsysCanvasAppearance) => void;
  thinkingMode?: UnsysCanvasThinkingModeSetting;
  onThinkingModeChange?: (mode: UnsysCanvasThinkingModeSetting) => void;
  availableThinkingModes?: readonly UnsysCanvasThinkingModeId[];
  showThinkingModeSwitcher?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [collabRelay, setCollabRelay] = useState("");
  const [capturePrefs, setCapturePrefs] = useState<UnsysCanvasCapturePrefs>(() => readUnsysCanvasCapturePrefs());

  useEffect(() => {
    const stored = readUnsysCanvasLocalSettings();
    setApiKey(stored.apiKey);
    setBaseUrl(stored.baseUrl);
    setCollabRelay(readUnsysCanvasCollabRelay());
    setCapturePrefs(readUnsysCanvasCapturePrefs());
  }, []);

  const saveCapture = (next: UnsysCanvasCapturePrefs) => {
    setCapturePrefs(next);
    writeUnsysCanvasCapturePrefs(next);
    onChange?.();
  };

  const save = () => {
    writeUnsysCanvasLocalSettings({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim() });
    writeUnsysCanvasCollabRelay(collabRelay);
    writeUnsysCanvasCapturePrefs(capturePrefs);
    onChange?.();
    setOpen(false);
  };

  return (
    <div
      className="shrink-0 border-b"
      style={{
        borderColor: "var(--unsys-canvas-sidebar-border)",
        backgroundColor: "var(--unsys-canvas-sidebar-bg)",
        color: "var(--unsys-canvas-sidebar-text)",
      }}
    >
      <button
        type="button"
        data-unsys-canvas-settings-open
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: "var(--unsys-canvas-sidebar-muted)" }}
      >
        Settings
      </button>
      {open ? (
        <form
          data-unsys-canvas-settings
          className="flex flex-col gap-2 border-t px-3 py-3"
          style={{ borderColor: "var(--unsys-canvas-sidebar-border)" }}
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <fieldset className="flex flex-col gap-1">
            <legend className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
              Board look
            </legend>
            <div className="grid grid-cols-2 gap-1">
              {(["dark", "light"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  data-unsys-canvas-appearance={value}
                  aria-pressed={appearance === value}
                  onClick={() => onAppearanceChange?.(value)}
                  className="border px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: appearance === value
                      ? "var(--unsys-canvas-sidebar-accent)"
                      : "var(--unsys-canvas-sidebar-border)",
                    backgroundColor: appearance === value
                      ? "var(--unsys-canvas-sidebar-accent)"
                      : "var(--unsys-canvas-sidebar-panel)",
                    color: appearance === value
                      ? "var(--unsys-canvas-sidebar-bg)"
                      : "var(--unsys-canvas-sidebar-text)",
                  }}
                >
                  {value === "dark" ? "Dark" : "Light"}
                </button>
              ))}
            </div>
          </fieldset>
          <UnsysCanvasThinkingModePicker
            value={thinkingMode}
            availableThinkingModes={availableThinkingModes}
            showThinkingModeSwitcher={showThinkingModeSwitcher}
            onChange={(mode) => {
              writeUnsysCanvasThinkingMode(mode);
              onThinkingModeChange?.(mode);
            }}
          />
          <label className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
            xAI / OpenAI-compatible API key
            <input
              type="password"
              name="apiKey"
              autoComplete="off"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="xai-… or AI_API_KEY"
              className="mt-1 w-full border px-2 py-1.5 font-mono text-[12px]"
              style={{
                borderColor: "var(--unsys-canvas-sidebar-border)",
                backgroundColor: "var(--unsys-canvas-sidebar-panel)",
                color: "var(--unsys-canvas-sidebar-text)",
              }}
            />
          </label>
          <label className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
            Base URL (optional)
            <input
              type="text"
              name="baseUrl"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://api.x.ai/v1"
              className="mt-1 w-full border px-2 py-1.5 font-mono text-[12px]"
              style={{
                borderColor: "var(--unsys-canvas-sidebar-border)",
                backgroundColor: "var(--unsys-canvas-sidebar-panel)",
                color: "var(--unsys-canvas-sidebar-text)",
              }}
            />
          </label>
          <label className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
            Collaboration relay (WebSocket)
            <input
              type="url"
              name="collabRelay"
              value={collabRelay}
              onChange={(event) => setCollabRelay(event.target.value)}
              placeholder={DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL}
              className="mt-1 w-full border px-2 py-1.5 font-mono text-[12px]"
              style={{
                borderColor: "var(--unsys-canvas-sidebar-border)",
                backgroundColor: "var(--unsys-canvas-sidebar-panel)",
                color: "var(--unsys-canvas-sidebar-text)",
              }}
            />
          </label>
          <p className="font-mono text-[10px] leading-snug" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
            Env vars XAI_API_KEY / AI_API_KEY and optional AI_BASE_URL also work. This
            field stays in the browser only.
          </p>
          <p className="font-mono text-[10px] leading-snug" style={{ color: "var(--unsys-canvas-sidebar-muted)" }}>
            Invite uses the hosted Railway relay by default. Override with any
            ws:// or wss:// URL, or clear the field to return to the default.
          </p>
          <UnsysCanvasDataCaptureSettings prefs={capturePrefs} onPrefsChange={saveCapture} />
          <button
            type="submit"
            className="border px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
            style={{
              borderColor: "var(--unsys-canvas-sidebar-accent)",
              backgroundColor: "var(--unsys-canvas-sidebar-accent)",
              color: "var(--unsys-canvas-sidebar-bg)",
            }}
          >
            Save
          </button>
        </form>
      ) : null}
    </div>
  );
}
