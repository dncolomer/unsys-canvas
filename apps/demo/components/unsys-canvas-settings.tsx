"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL,
  readUnsysCanvasCollabRelay,
  readUnsysCanvasLocalSettings,
  writeUnsysCanvasCollabRelay,
  writeUnsysCanvasLocalSettings,
} from "@/lib/ai/local-settings";

export function UnsysCanvasSettings({
  onChange,
}: {
  onChange?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [collabRelay, setCollabRelay] = useState("");

  useEffect(() => {
    const stored = readUnsysCanvasLocalSettings();
    setApiKey(stored.apiKey);
    setBaseUrl(stored.baseUrl);
    setCollabRelay(readUnsysCanvasCollabRelay());
  }, []);

  const save = () => {
    writeUnsysCanvasLocalSettings({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim() });
    writeUnsysCanvasCollabRelay(collabRelay);
    onChange?.();
    setOpen(false);
  };

  return (
    <div className="shrink-0 border-b border-white/20 bg-black text-white">
      <button
        type="button"
        data-unsys-canvas-settings-open
        onClick={() => setOpen((value) => !value)}
        className="w-full px-3 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80 hover:text-white"
      >
        Settings
      </button>
      {open ? (
        <form
          data-unsys-canvas-settings
          className="flex flex-col gap-2 border-t border-white/20 px-3 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
            xAI / OpenAI-compatible API key
            <input
              type="password"
              name="apiKey"
              autoComplete="off"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="xai-… or AI_API_KEY"
              className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
            />
          </label>
          <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
            Base URL (optional)
            <input
              type="text"
              name="baseUrl"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://api.x.ai/v1"
              className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
            />
          </label>
          <label className="font-mono text-[10px] uppercase tracking-wider text-white/60">
            Collaboration relay (WebSocket)
            <input
              type="url"
              name="collabRelay"
              value={collabRelay}
              onChange={(event) => setCollabRelay(event.target.value)}
              placeholder={DEFAULT_UNSYS_CANVAS_COLLAB_RELAY_URL}
              className="mt-1 w-full border border-white/30 bg-neutral-950 px-2 py-1.5 font-mono text-[12px] text-white"
            />
          </label>
          <p className="font-mono text-[10px] leading-snug text-white/50">
            Env vars XAI_API_KEY / AI_API_KEY and optional AI_BASE_URL also work. This
            field stays in the browser only.
          </p>
          <p className="font-mono text-[10px] leading-snug text-white/50">
            Invite uses the hosted Railway relay by default. Override with any
            ws:// or wss:// URL, or clear the field to return to the default.
          </p>
          <button
            type="submit"
            className="border border-white bg-white px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-black hover:bg-neutral-200"
          >
            Save
          </button>
        </form>
      ) : null}
    </div>
  );
}
