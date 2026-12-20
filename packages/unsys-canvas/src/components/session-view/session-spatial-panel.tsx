"use client";

import {
  CommandMark,
  UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS,
  UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS,
} from "@/components/excalidraw-canvas/command-plate";
import { useCanvasCommandApi } from "@/components/session-view/session-command-bridge";
import { useSpatialToolsApi } from "@/components/session-view/spatial-tools-context";
import {
  UNSYS_CANVAS_SPATIAL_FEATURE_IDS,
  UNSYS_CANVAS_SPATIAL_FEATURE_LABELS,
  type UnsysCanvasSpatialFeatureId,
} from "@/lib/work-canvas/work-canvas-spatial-features";

const LENS_TILES: { id: UnsysCanvasSpatialFeatureId; commandId: string; label: string }[] = [
  { id: "poke", commandId: "poke", label: "Stress-test" },
  { id: "lens-first-principles", commandId: "lens-first-principles", label: "First principles" },
  { id: "lens-steelman", commandId: "lens-steelman", label: "Steelman" },
  { id: "lens-falsify", commandId: "lens-falsify", label: "Falsify" },
  { id: "lens-example", commandId: "lens-example", label: "Example" },
  { id: "crystallize", commandId: "crystallize", label: "Crystallize" },
  { id: "unpack", commandId: "unpack", label: "Unpack" },
  { id: "fork-ghosts", commandId: "fork-ghosts", label: "Fork" },
  { id: "distill-seed", commandId: "distill-seed", label: "Seed" },
];

export const UNSYS_CANVAS_SPATIAL_TAB_ID = "spatial";

export function CanvasSpatialPanel() {
  const api = useSpatialToolsApi();
  const bridge = useCanvasCommandApi();
  if (!api) {
    return (
      <p className="px-3 py-3 font-mono text-[12px] leading-snug text-white/70">
        Spatial tools load with the board.
      </p>
    );
  }
  const ready = Boolean(bridge);
  const selectionReady = ready && (api.selectionActive || api.scopeLocked);
  return (
    <div data-unsys-canvas-spatial-panel className="flex max-h-[28rem] flex-col overflow-y-auto">
      <div className="grid shrink-0 grid-cols-2 gap-0.5 px-1.5 pt-0.5">
        {LENS_TILES.filter((tile) => api.features[tile.id]).map((tile) => (
          <button
            key={tile.id}
            type="button"
            data-unsys-canvas-command={tile.commandId}
            disabled={!selectionReady}
            onClick={() => api.runLens(tile.commandId)}
            className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}
          >
            <CommandMark id="simplify" className={UNSYS_CANVAS_COMMAND_SIDEBAR_MARK_CLASS} />
            <span className="min-w-0 truncate">{tile.label}</span>
          </button>
        ))}
        {api.features.region ? (
          <button
            type="button"
            data-unsys-canvas-command="region"
            aria-pressed={api.regionMode}
            disabled={!ready}
            onClick={() => api.setRegionMode(!api.regionMode)}
            className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}
          >
            <span className="min-w-0 truncate">{api.regionMode ? "Lasso on" : "Region"}</span>
          </button>
        ) : null}
        {api.features.radar ? (
          <button
            type="button"
            aria-pressed={api.radarOn}
            disabled={!ready}
            onClick={api.toggleRadar}
            className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}
          >
            <span className="min-w-0 truncate">Radar</span>
          </button>
        ) : null}
        {api.features.tethers ? (
          <button
            type="button"
            aria-pressed={api.tethersOn}
            disabled={!ready}
            onClick={api.toggleTethers}
            className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS}
          >
            <span className="min-w-0 truncate">Tethers</span>
          </button>
        ) : null}
      </div>
      {api.features.math ? <MathDock api={api} /> : null}
      {api.features.inspect ? <InspectDock api={api} /> : null}
      {api.features.bookmarks ? <BookmarkDock api={api} /> : null}
      <div className="border-t border-white/20 px-2 py-2">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-white/45">Tools on</p>
        <ul className="flex flex-col gap-1">
          {UNSYS_CANVAS_SPATIAL_FEATURE_IDS.map((id) => {
            const locked = Boolean(api.hostLocked[id]);
            return (
              <li key={id} className="flex items-center justify-between gap-2">
                <label className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-white/80">
                  <input
                    type="checkbox"
                    data-unsys-canvas-spatial-feature={id}
                    checked={api.features[id]}
                    disabled={locked}
                    onChange={(event) => api.setFeature(id, event.target.checked)}
                    className="h-3 w-3 accent-white"
                  />
                  <span className="truncate">{UNSYS_CANVAS_SPATIAL_FEATURE_LABELS[id]}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function MathDock({ api }: { api: NonNullable<ReturnType<typeof useSpatialToolsApi>> }) {
  const math = api.math;
  const plotOk = math.plot && math.plot.ok && math.expression.includes("x");
  return (
    <div
      data-unsys-canvas-math
      className={`border-t border-white/20 px-2 py-2 ${api.focusPanel === "math" ? "bg-white/5" : ""}`}
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/45">Quick math</p>
      <textarea
        data-unsys-canvas-math-prompt
        rows={2}
        value={math.prompt}
        placeholder="sum of 1/n up to 10000"
        onChange={(event) => math.setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            math.translate();
          }
        }}
        className="mt-1 w-full resize-none border border-white/35 bg-neutral-950 px-1.5 py-1 font-mono text-[11px] text-white placeholder:text-white/30"
      />
      <button
        type="button"
        className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS + " mt-1"}
        disabled={math.translating || !math.prompt.trim()}
        onClick={math.translate}
      >
        {math.translating ? "Translating" : "Translate"}
      </button>
      <textarea
        data-unsys-canvas-math-expression
        rows={2}
        value={math.expression}
        placeholder="sum(1/n, n=1..10000)"
        onChange={(event) => math.setExpression(event.target.value)}
        className="mt-1 w-full resize-none border border-white/35 bg-neutral-950 px-1.5 py-1 font-mono text-[11px] text-white placeholder:text-white/30"
      />
      <div className="mt-1 font-mono text-[11px] text-white/75">
        {math.result?.ok ? `= ${math.result.value}` : math.error || math.result?.error || ""}
      </div>
      {plotOk ? (
        <div className="mt-2" dangerouslySetInnerHTML={{ __html: math.plot && math.plot.ok ? math.plot.svg : "" }} />
      ) : null}
      <button type="button" className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS + " mt-1"} onClick={math.place}>
        Place on canvas
      </button>
    </div>
  );
}

function InspectDock({ api }: { api: NonNullable<ReturnType<typeof useSpatialToolsApi>> }) {
  return (
    <div
      data-unsys-canvas-inspect
      className={`border-t border-white/20 px-2 py-2 ${api.focusPanel === "inspect" ? "bg-white/5" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/45">Inspect graph</p>
        <button type="button" className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS} onClick={api.copyInspect}>
          Copy
        </button>
      </div>
      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-white/80">
        {api.inspectText || "(none)"}
      </pre>
    </div>
  );
}

function BookmarkDock({ api }: { api: NonNullable<ReturnType<typeof useSpatialToolsApi>> }) {
  return (
    <div
      data-unsys-canvas-region-bookmarks
      className={`border-t border-white/20 px-2 py-2 ${api.focusPanel === "bookmarks" ? "bg-white/5" : ""}`}
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/45">Region bookmarks</p>
      <input
        value={api.bookmarks.name}
        placeholder="Name this region"
        onChange={(event) => api.bookmarks.setName(event.target.value)}
        className="mt-1 w-full border border-white/35 bg-neutral-950 px-1.5 py-1 font-mono text-[11px] text-white placeholder:text-white/30"
      />
      <button type="button" className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS + " mt-1"} onClick={api.bookmarks.save}>
        Save region
      </button>
      <ul className="mt-2 flex flex-col gap-1">
        {api.bookmarks.items.map((item) => (
          <li key={item.id} className="flex gap-1">
            <button type="button" className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS} onClick={() => api.bookmarks.jump(item.id)}>
              {item.name}
            </button>
            <button type="button" className={UNSYS_CANVAS_COMMAND_SIDEBAR_CLASS} onClick={() => api.bookmarks.remove(item.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
