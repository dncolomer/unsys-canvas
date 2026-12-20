"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  unsysCanvasSceneToViewport,
  unsysCanvasSelectionHostRect,
  unsysCanvasViewportToScene,
  type UnsysCanvasViewportAppState,
} from "@/lib/work-canvas/work-canvas-chrome";
import {
  formatUnsysCanvasSpatialContext,
  unsysCanvasElementsInRect,
} from "@/lib/work-canvas/work-canvas-spatial-graph";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import type { UnsysCanvasTensionPin } from "@/lib/work-canvas/work-canvas-tension";
import type { UnsysCanvasTether } from "@/lib/work-canvas/work-canvas-tethers";
import {
  evaluateUnsysCanvasMath,
  plotUnsysCanvasFn,
} from "@/lib/work-canvas/work-canvas-math";
import type { UnsysCanvasRegionBookmark } from "@/lib/work-canvas/work-canvas-region-bookmarks";

type LensId =
  | "poke"
  | "lens-first-principles"
  | "lens-steelman"
  | "lens-falsify"
  | "lens-example"
  | "crystallize"
  | "unpack"
  | "fork-ghosts"
  | "distill-seed";

export function WorkCanvasSpatialChrome({
  host,
  appState,
  scoped,
  allElements,
  regionMode,
  onRegionMode,
  onRegionSelect,
  tethersOn,
  onToggleTethers,
  tethers,
  radarOn,
  onToggleRadar,
  pins,
  onPin,
  onAcceptGhosts,
  onDismissGhosts,
  onLens,
  inspectOpen,
  inspectText,
  onInspect,
  onCopyInspect,
  mathOpen,
  onToggleMath,
  onPlaceMath,
  bookmarks,
  onSaveBookmark,
  onJumpBookmark,
  onDeleteBookmark,
  scopeLocked,
  onClearScope,
}: {
  host: HTMLElement | null;
  appState: UnsysCanvasViewportAppState | null;
  scoped: UnsysCanvasElement[];
  allElements: UnsysCanvasElement[];
  regionMode: boolean;
  onRegionMode: (on: boolean) => void;
  onRegionSelect: (els: UnsysCanvasElement[]) => void;
  tethersOn: boolean;
  onToggleTethers: () => void;
  tethers: UnsysCanvasTether[];
  radarOn: boolean;
  onToggleRadar: () => void;
  pins: UnsysCanvasTensionPin[];
  onPin: (pin: UnsysCanvasTensionPin) => void;
  onAcceptGhosts: () => void;
  onDismissGhosts: () => void;
  onLens: (id: LensId) => void;
  inspectOpen: boolean;
  inspectText: string;
  onInspect: () => void;
  onCopyInspect: () => void;
  mathOpen: boolean;
  onToggleMath: () => void;
  onPlaceMath: (text: string, plot?: ReturnType<typeof plotUnsysCanvasFn>) => void;
  bookmarks: readonly UnsysCanvasRegionBookmark[];
  onSaveBookmark: (name: string) => void;
  onJumpBookmark: (id: string) => void;
  onDeleteBookmark: (id: string) => void;
  scopeLocked: boolean;
  onClearScope: () => void;
}) {
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [expr, setExpr] = useState("sum(1/n, n=1..10000)");
  const [bookmarkName, setBookmarkName] = useState("");
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const hostBox = host?.getBoundingClientRect() ?? null;
  const barRect = scoped.length
    ? unsysCanvasSelectionHostRect(scoped, appState, hostBox)
    : null;
  const allElementsRef = useRef(allElements);
  allElementsRef.current = allElements;
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const onRegionSelectRef = useRef(onRegionSelect);
  onRegionSelectRef.current = onRegionSelect;
  const onRegionModeRef = useRef(onRegionMode);
  onRegionModeRef.current = onRegionMode;

  useEffect(() => {
    if (!regionMode || !host) return;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest(".unsys-spatial-bar, .unsys-spatial-panel, .unsys-spatial-scope")) return;
      event.preventDefault();
      event.stopPropagation();
      const box = host.getBoundingClientRect();
      setDrag({
        x0: event.clientX - box.left,
        y0: event.clientY - box.top,
        x1: event.clientX - box.left,
        y1: event.clientY - box.top,
      });
    };
    const onMove = (event: PointerEvent) => {
      setDrag((prev) => {
        if (!prev) return prev;
        const box = host.getBoundingClientRect();
        return { ...prev, x1: event.clientX - box.left, y1: event.clientY - box.top };
      });
    };
    const onUp = () => {
      setDrag((prev) => {
        const view = appStateRef.current;
        if (!prev || !view) return null;
        const minX = Math.min(prev.x0, prev.x1);
        const maxX = Math.max(prev.x0, prev.x1);
        const minY = Math.min(prev.y0, prev.y1);
        const maxY = Math.max(prev.y0, prev.y1);
        if (maxX - minX < 8 || maxY - minY < 8) return null;
        const a = unsysCanvasViewportToScene({ x: minX, y: minY }, view);
        const b = unsysCanvasViewportToScene({ x: maxX, y: maxY }, view);
        const hits = unsysCanvasElementsInRect(allElementsRef.current, {
          minX: Math.min(a.x, b.x),
          minY: Math.min(a.y, b.y),
          maxX: Math.max(a.x, b.x),
          maxY: Math.max(a.y, b.y),
        });
        if (hits.length) onRegionSelectRef.current(hits);
        onRegionModeRef.current(false);
        return null;
      });
    };
    host.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [host, regionMode]);

  const math = useMemo(() => evaluateUnsysCanvasMath(expr), [expr]);
  const plot = useMemo(() => plotUnsysCanvasFn(expr.includes("x") ? expr : "sin(x)"), [expr]);

  const barStyle = barRect
    ? { left: Math.max(8, barRect.left), top: Math.max(8, barRect.top - 40) }
    : { left: 12, top: 64 };

  return (
    <>
      {scopeLocked ? (
        <div className="unsys-spatial-scope">
          Region locked ({scoped.length})
          <button type="button" onClick={onClearScope} style={{ marginLeft: 8 }}>
            Unlock
          </button>
        </div>
      ) : null}
      <div className="unsys-spatial-bar" style={barStyle} data-unsys-canvas-spatial-bar>
        <button type="button" aria-pressed={regionMode} onClick={() => onRegionMode(!regionMode)}>
          Region
        </button>
        {scoped.length ? (
          <>
            <button type="button" onClick={() => onLens("poke")}>
              Stress-test
            </button>
            <button type="button" onClick={() => onLens("lens-first-principles")}>
              First principles
            </button>
            <button type="button" onClick={() => onLens("lens-steelman")}>
              Steelman
            </button>
            <button type="button" onClick={() => onLens("lens-falsify")}>
              Falsify
            </button>
            <button type="button" onClick={() => onLens("lens-example")}>
              Example
            </button>
            <button type="button" onClick={() => onLens("crystallize")}>
              Crystallize
            </button>
            <button type="button" onClick={() => onLens("unpack")}>
              Unpack
            </button>
            <button type="button" onClick={() => onLens("fork-ghosts")}>
              Fork
            </button>
            <button type="button" onClick={() => onLens("distill-seed")}>
              Seed
            </button>
          </>
        ) : null}
        <button type="button" onClick={onAcceptGhosts}>
          Accept ghosts
        </button>
        <button type="button" onClick={onDismissGhosts}>
          Dismiss
        </button>
        <button type="button" aria-pressed={radarOn} onClick={onToggleRadar}>
          Radar
        </button>
        <button type="button" aria-pressed={tethersOn} onClick={onToggleTethers}>
          Tethers
        </button>
        <button type="button" aria-pressed={inspectOpen} onClick={onInspect}>
          Inspect graph
        </button>
        <button type="button" aria-pressed={mathOpen} onClick={onToggleMath}>
          Math
        </button>
        <button type="button" aria-pressed={bookmarksOpen} onClick={() => setBookmarksOpen((on) => !on)}>
          Regions
        </button>
      </div>
      {regionMode && drag ? (
        <div
          className="unsys-spatial-lasso"
          style={{
            left: Math.min(drag.x0, drag.x1),
            top: Math.min(drag.y0, drag.y1),
            width: Math.abs(drag.x1 - drag.x0),
            height: Math.abs(drag.y1 - drag.y0),
          }}
        />
      ) : null}
      {radarOn
        ? pins.map((pin) => {
            const pt = unsysCanvasSceneToViewport({ x: pin.x, y: pin.y }, appState);
            return (
              <button
                key={pin.id}
                type="button"
                className="unsys-spatial-pin"
                title={pin.probe}
                style={{
                  left: pt.x - (hostBox?.left ?? 0),
                  top: pt.y - (hostBox?.top ?? 0),
                }}
                onClick={() => onPin(pin)}
              />
            );
          })
        : null}
      {tethersOn && tethers.length && hostBox ? (
        <svg className="unsys-spatial-tether" width="100%" height="100%">
          {tethers.map((tether) => {
            const a = unsysCanvasSceneToViewport(tether.from, appState);
            const b = unsysCanvasSceneToViewport(tether.to, appState);
            const ox = hostBox.left;
            const oy = hostBox.top;
            return (
              <g key={`${tether.fromId}-${tether.toId}`}>
                <line
                  x1={a.x - ox}
                  y1={a.y - oy}
                  x2={b.x - ox}
                  y2={b.y - oy}
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
              </g>
            );
          })}
        </svg>
      ) : null}
      {inspectOpen ? (
        <div className="unsys-spatial-panel" style={{ left: 12, top: 108 }} data-unsys-canvas-inspect>
          <div style={{ display: "flex", gap: 6 }}>
            <strong>Inspect / Copy context (Mermaid)</strong>
            <button type="button" onClick={onCopyInspect}>
              Copy
            </button>
            <button type="button" onClick={onInspect}>
              Close
            </button>
          </div>
          <pre>{inspectText || formatUnsysCanvasSpatialContext(allElements, scoped.map((el) => el.id))}</pre>
        </div>
      ) : null}
      {mathOpen ? (
        <div className="unsys-spatial-panel" style={{ right: 12, top: 108, left: "auto" }} data-unsys-canvas-math>
          <div style={{ display: "flex", gap: 6 }}>
            <strong>Quick math</strong>
            <button type="button" onClick={onToggleMath}>
              Close
            </button>
          </div>
          <textarea rows={2} value={expr} onChange={(event) => setExpr(event.target.value)} />
          <div style={{ marginTop: 6, fontSize: 12 }}>
            {math.ok ? `= ${math.value}` : math.error}
          </div>
          {expr.includes("x") && plot.ok ? (
            <div
              style={{ marginTop: 8 }}
              dangerouslySetInnerHTML={{ __html: plot.svg }}
            />
          ) : null}
          <button
            type="button"
            style={{ marginTop: 8 }}
            onClick={() =>
              onPlaceMath(
                math.ok ? `${expr} = ${math.value}` : expr,
                plot.ok ? plot : undefined,
              )
            }
          >
            Place on canvas
          </button>
        </div>
      ) : null}
      {bookmarksOpen ? (
      <div className="unsys-spatial-panel" style={{ right: 12, bottom: 92, left: "auto", top: "auto", maxHeight: 180 }}>
        <strong>Region bookmarks</strong>
        <input
          value={bookmarkName}
          placeholder="Name this region"
          onChange={(event) => setBookmarkName(event.target.value)}
        />
        <button
          type="button"
          style={{ marginTop: 6 }}
          onClick={() => {
            if (!bookmarkName.trim()) return;
            onSaveBookmark(bookmarkName.trim());
            setBookmarkName("");
          }}
        >
          Save region
        </button>
        <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
          {bookmarks.map((item) => (
            <li key={item.id} style={{ display: "flex", gap: 6, marginTop: 4 }}>
              <button type="button" onClick={() => onJumpBookmark(item.id)}>
                {item.name}
              </button>
              <button type="button" onClick={() => onDeleteBookmark(item.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
      ) : null}
    </>
  );
}
