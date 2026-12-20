"use client";

import { useMemo, type ReactNode } from "react";
import {
  unsysCanvasEvalProbeExpression,
  unsysCanvasFormatProbeValue,
  unsysCanvasProbeParams,
  unsysCanvasSampleProbeCurve,
  type UnsysCanvasProbeSlider,
  type UnsysCanvasProbeSpec,
} from "@/lib/thinking-mode/probe-math";

function CurveSvg({
  samples,
}: {
  samples: readonly { x: number; y: number | null }[];
}) {
  const pts = samples.filter((item) => item.y != null) as { x: number; y: number }[];
  if (pts.length < 2) {
    return (
      <svg viewBox="0 0 240 88" className="h-[88px] w-full" aria-hidden="true">
        <text x="12" y="48" fill="currentColor" fontSize="10" opacity="0.6">
          No finite samples
        </text>
      </svg>
    );
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (minX === maxX) {
    minX -= 1;
    maxX += 1;
  }
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const w = 240;
  const h = 88;
  const pad = 8;
  const sx = (x: number) => pad + ((x - minX) / (maxX - minX)) * (w - pad * 2);
  const sy = (y: number) => h - pad - ((y - minY) / (maxY - minY)) * (h - pad * 2);
  const d = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[88px] w-full" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.9" />
    </svg>
  );
}

export function ProbeDeckBar({
  hunch,
  onHunchChange,
  spec,
  expression,
  onExpressionChange,
  sliders,
  onSliderChange,
  onNumeric,
  onConsequence,
  onStamp,
  consequence,
  busy,
  dockStart,
  dockEnd,
}: {
  hunch: string;
  onHunchChange: (value: string) => void;
  spec: UnsysCanvasProbeSpec | null;
  expression: string;
  onExpressionChange: (value: string) => void;
  sliders: readonly UnsysCanvasProbeSlider[];
  onSliderChange: (name: string, value: number) => void;
  onNumeric: () => void;
  onConsequence: () => void;
  onStamp: () => void;
  consequence: string | null;
  busy: boolean;
  dockStart?: ReactNode;
  dockEnd?: ReactNode;
}) {
  const params = useMemo(() => unsysCanvasProbeParams(sliders), [sliders]);
  const evalResult = useMemo(
    () => (expression.trim() ? unsysCanvasEvalProbeExpression(expression, params) : null),
    [expression, params],
  );
  const samples = useMemo(() => {
    if (!expression.trim()) return [];
    const names = sliders.map((item) => item.name);
    if (!names.includes("x") && spec?.kind !== "curve") return [];
    return unsysCanvasSampleProbeCurve(expression, params);
  }, [expression, params, sliders, spec?.kind]);
  const showCurve = samples.length > 0;

  return (
    <div
      data-unsys-canvas-probe-deck
      className="pointer-events-auto absolute bottom-3 left-1/2 z-[60] w-[min(52rem,calc(100%-1.5rem))] -translate-x-1/2"
    >
      <div
        className="border border-white/40 bg-black/85 px-2 py-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
        data-unsys-canvas-prompt-frame
      >
        <div className="mb-1.5 flex items-center gap-1">
          {dockStart}
          <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-white/60">
            Probe Deck
          </span>
          <span className="ml-auto" />
          {dockEnd}
        </div>
        <div className="flex flex-col gap-1.5 sm:flex-row">
          <input
            data-unsys-canvas-probe-hunch
            value={hunch}
            onChange={(event) => onHunchChange(event.target.value)}
            placeholder="Hunch, formula, or plot 1/x and ln(x)"
            className="min-w-0 flex-1 border border-white/25 bg-black px-2 py-1.5 font-mono text-[12px] text-white placeholder:text-white/35"
          />
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              data-unsys-canvas-probe-numeric
              disabled={busy}
              onClick={onNumeric}
              className="border border-white/45 bg-black px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider hover:border-white disabled:opacity-50"
            >
              Numeric
            </button>
            <button
              type="button"
              data-unsys-canvas-probe-consequence
              disabled={busy}
              onClick={onConsequence}
              className="border border-white/45 bg-black px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider hover:border-white disabled:opacity-50"
            >
              Falsify
            </button>
          </div>
        </div>
        {expression ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_11rem]">
            <div>
              <label className="font-mono text-[9px] uppercase tracking-wider text-white/50">
                Expression
                <input
                  data-unsys-canvas-probe-expression
                  value={expression}
                  onChange={(event) => onExpressionChange(event.target.value)}
                  className="mt-0.5 w-full border border-white/20 bg-black px-2 py-1 font-mono text-[12px] text-white"
                />
              </label>
              {showCurve ? (
                <div className="mt-1 text-white/80" data-unsys-canvas-probe-curve>
                  <CurveSvg samples={samples} />
                </div>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-2">
                {sliders.map((slider) => (
                  <label
                    key={slider.name}
                    className="flex min-w-[9rem] flex-1 flex-col font-mono text-[9px] uppercase tracking-wider text-white/50"
                  >
                    {slider.name} {unsysCanvasFormatProbeValue(slider.value)}
                    <input
                      type="range"
                      min={slider.min}
                      max={slider.max}
                      step={slider.step}
                      value={slider.value}
                      data-unsys-canvas-probe-slider={slider.name}
                      onChange={(event) => onSliderChange(slider.name, Number(event.target.value))}
                    />
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-between border border-white/15 px-2 py-1.5">
              <div className="font-mono text-[9px] uppercase tracking-wider text-white/50">Readout</div>
              <div
                data-unsys-canvas-probe-readout
                className="font-mono text-[18px] leading-none text-white"
              >
                {evalResult?.ok ? unsysCanvasFormatProbeValue(evalResult.value) : evalResult?.error || "…"}
              </div>
              <button
                type="button"
                data-unsys-canvas-probe-stamp
                onClick={onStamp}
                className="mt-2 border border-white/40 px-2 py-1 font-mono text-[10px] uppercase tracking-wider hover:border-white"
              >
                Stamp observation
              </button>
            </div>
          </div>
        ) : null}
        {consequence ? (
          <p
            data-unsys-canvas-probe-consequence-card
            className="mt-2 border border-white/20 bg-white/5 px-2 py-1.5 font-mono text-[12px] leading-snug text-white/90"
          >
            {consequence}
          </p>
        ) : null}
      </div>
    </div>
  );
}
