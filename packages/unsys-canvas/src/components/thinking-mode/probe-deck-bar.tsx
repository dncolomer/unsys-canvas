"use client";

import { useMemo, type FormEvent, type ReactNode } from "react";
import {
  unsysCanvasEvalProbeExpression,
  unsysCanvasFormatProbeValue,
  unsysCanvasProbeParams,
  unsysCanvasSampleProbeCurve,
} from "@/lib/thinking-mode/probe-math";
import {
  UNSYS_CANVAS_PROBE_DISMISS_LABEL,
  UNSYS_CANVAS_PROBE_PLACEHOLDER,
  UNSYS_CANVAS_PROBE_SHAPE_IDS,
  UNSYS_CANVAS_PROBE_SHAPE_LABEL,
  UNSYS_CANVAS_PROBE_STAMP_LABEL,
  UNSYS_CANVAS_PROBE_SUBMIT_LABEL,
  UNSYS_CANVAS_PROBE_TEST_LABELS,
  unsysCanvasProbeDiagramLayout,
  type UnsysCanvasProbeObservation,
  type UnsysCanvasProbeShapeId,
} from "@/lib/thinking-mode/probe-observation";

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

function DiagramSvg({ observation }: { observation: Extract<UnsysCanvasProbeObservation, { kind: "diagram" }> }) {
  const width = 320;
  const height = 128;
  const laid = unsysCanvasProbeDiagramLayout(observation.nodes, width, height);
  const byId = new Map(laid.map((item) => [item.id, item]));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[128px] w-full"
      data-unsys-canvas-probe-diagram
      aria-hidden="true"
    >
      <defs>
        <marker id="unsys-probe-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <polygon points="0 0, 7 3.5, 0 7" fill="currentColor" />
        </marker>
      </defs>
      {observation.edges.map((edge, index) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) return null;
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        return (
          <g key={`${edge.from}-${edge.to}-${index}`}>
            <line
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="currentColor"
              strokeWidth="1.2"
              opacity="0.7"
              markerEnd="url(#unsys-probe-arrow)"
            />
            {edge.label ? (
              <text x={mx} y={my - 4} fill="currentColor" fontSize="8" textAnchor="middle" opacity="0.75">
                {edge.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {observation.nodes.map((node) => {
        const pos = byId.get(node.id);
        if (!pos) return null;
        return (
          <g key={node.id}>
            <rect
              x={pos.x - 36}
              y={pos.y - 12}
              width="72"
              height="24"
              rx="2"
              fill="currentColor"
              fillOpacity="0.12"
              stroke="currentColor"
              strokeWidth="1"
            />
            <text x={pos.x} y={pos.y + 3} fill="currentColor" fontSize="9" textAnchor="middle">
              {node.label.slice(0, 16)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ObservationPreview({
  observation,
  onExpressionChange,
  onSliderChange,
}: {
  observation: UnsysCanvasProbeObservation;
  onExpressionChange: (value: string) => void;
  onSliderChange: (name: string, value: number) => void;
}) {
  if (observation.kind === "test") {
    return (
      <div data-unsys-canvas-probe-test className="grid gap-1 font-mono text-[12px] leading-snug text-white/90">
        {observation.title ? (
          <div className="text-[9px] uppercase tracking-wider text-white/50">{observation.title}</div>
        ) : null}
        <p>
          <span className="text-white/45">{UNSYS_CANVAS_PROBE_TEST_LABELS.ifHolds}: </span>
          {observation.ifHolds}
        </p>
        <p>
          <span className="text-white/45">{UNSYS_CANVAS_PROBE_TEST_LABELS.stress}: </span>
          {observation.stress}
        </p>
        <p>
          <span className="text-white/45">{UNSYS_CANVAS_PROBE_TEST_LABELS.check}: </span>
          {observation.check}
        </p>
      </div>
    );
  }
  if (observation.kind === "table") {
    return (
      <div data-unsys-canvas-probe-table className="overflow-x-auto">
        {observation.title ? (
          <div className="mb-1 font-mono text-[9px] uppercase tracking-wider text-white/50">
            {observation.title}
          </div>
        ) : null}
        <table className="w-full border-collapse font-mono text-[11px] text-white/90">
          <thead>
            <tr>
              {observation.columns.map((col) => (
                <th
                  key={col}
                  className="border border-white/20 px-1.5 py-1 text-left text-[9px] uppercase tracking-wider text-white/55"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {observation.rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="border border-white/15 px-1.5 py-1 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (observation.kind === "diagram") {
    return (
      <div>
        {observation.title ? (
          <div className="mb-1 font-mono text-[9px] uppercase tracking-wider text-white/50">
            {observation.title}
          </div>
        ) : null}
        <DiagramSvg observation={observation} />
      </div>
    );
  }
  return <CurvePreview observation={observation} onExpressionChange={onExpressionChange} onSliderChange={onSliderChange} />;
}

function CurvePreview({
  observation,
  onExpressionChange,
  onSliderChange,
}: {
  observation: Extract<UnsysCanvasProbeObservation, { kind: "curve" }>;
  onExpressionChange: (value: string) => void;
  onSliderChange: (name: string, value: number) => void;
}) {
  const params = useMemo(() => unsysCanvasProbeParams(observation.sliders), [observation.sliders]);
  const axis = observation.independent || observation.sliders[0]?.name || "t";
  const axisSlider = observation.sliders.find((item) => item.name === axis) ?? observation.sliders[0];
  const evalResult = useMemo(
    () =>
      observation.expression.trim()
        ? unsysCanvasEvalProbeExpression(observation.expression, params)
        : null,
    [observation.expression, params],
  );
  const samples = useMemo(() => {
    if (!observation.expression.trim() || !axisSlider) return [];
    const rest = { ...params };
    delete rest[axis];
    return unsysCanvasSampleProbeCurve(observation.expression, rest, {
      name: axis,
      min: axisSlider.min,
      max: axisSlider.max,
      steps: 80,
    });
  }, [axis, axisSlider, observation.expression, params]);
  return (
    <div data-unsys-canvas-probe-curve-card className="grid gap-2 sm:grid-cols-[1fr_9rem]">
      <div>
        <label className="font-mono text-[9px] uppercase tracking-wider text-white/50">
          Expression
          <input
            data-unsys-canvas-probe-expression
            value={observation.expression}
            onChange={(event) => onExpressionChange(event.target.value)}
            className="mt-0.5 w-full border border-white/20 bg-black px-2 py-1 font-mono text-[12px] text-white"
          />
        </label>
        <div className="mt-1 text-white/80" data-unsys-canvas-probe-curve>
          <CurveSvg samples={samples} />
        </div>
        <div className="mt-1 flex flex-wrap gap-2">
          {observation.sliders.map((slider) => (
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
      <div className="flex flex-col justify-center border border-white/15 px-2 py-1.5">
        <div className="font-mono text-[9px] uppercase tracking-wider text-white/50">Readout</div>
        <div data-unsys-canvas-probe-readout className="font-mono text-[18px] leading-none text-white">
          {evalResult?.ok ? unsysCanvasFormatProbeValue(evalResult.value) : evalResult?.error || "…"}
        </div>
      </div>
    </div>
  );
}

export function ProbeDeckBar({
  hunch,
  onHunchChange,
  shape,
  onShapeChange,
  observation,
  onProbe,
  onStamp,
  onDismiss,
  onExpressionChange,
  onSliderChange,
  busy,
  dockStart,
  dockEnd,
}: {
  hunch: string;
  onHunchChange: (value: string) => void;
  shape: UnsysCanvasProbeShapeId;
  onShapeChange: (shape: UnsysCanvasProbeShapeId) => void;
  observation: UnsysCanvasProbeObservation | null;
  onProbe: () => void;
  onStamp: () => void;
  onDismiss: () => void;
  onExpressionChange: (value: string) => void;
  onSliderChange: (name: string, value: number) => void;
  busy: boolean;
  dockStart?: ReactNode;
  dockEnd?: ReactNode;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onProbe();
  };
  return (
    <div
      data-unsys-canvas-probe-deck
      className="pointer-events-auto absolute bottom-3 left-1/2 z-[60] w-[min(52rem,calc(100%-1.5rem))] -translate-x-1/2"
    >
      <form
        onSubmit={submit}
        className="border border-white/40 bg-black/85 px-2 py-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
        data-unsys-canvas-prompt-frame
      >
        <div className="mb-1.5 flex items-center gap-1">
          {dockStart}
          <span className="ml-auto" />
          {dockEnd}
        </div>
        <div className="flex flex-col gap-1.5 sm:flex-row">
          <input
            data-unsys-canvas-probe-hunch
            value={hunch}
            onChange={(event) => onHunchChange(event.target.value)}
            placeholder={UNSYS_CANVAS_PROBE_PLACEHOLDER}
            className="min-w-0 flex-1 border border-white/25 bg-black px-2 py-1.5 font-mono text-[12px] text-white placeholder:text-white/35"
          />
          <button
            type="submit"
            data-unsys-canvas-probe-submit
            disabled={busy}
            className="shrink-0 border border-white/45 bg-black px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider hover:border-white disabled:opacity-50"
          >
            {busy ? "…" : UNSYS_CANVAS_PROBE_SUBMIT_LABEL}
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1" data-unsys-canvas-probe-shapes>
          {UNSYS_CANVAS_PROBE_SHAPE_IDS.map((id) => {
            const active = id === shape;
            return (
              <button
                key={id}
                type="button"
                data-unsys-canvas-probe-shape={id}
                aria-pressed={active}
                onClick={() => onShapeChange(id)}
                className="border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
                style={{
                  borderColor: active ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.18)",
                  color: active ? "rgb(255,255,255)" : "rgba(255,255,255,0.55)",
                }}
              >
                {UNSYS_CANVAS_PROBE_SHAPE_LABEL[id]}
              </button>
            );
          })}
        </div>
        {observation ? (
          <div className="mt-2 border border-white/15 bg-white/5 px-2 py-2" data-unsys-canvas-probe-preview>
            <ObservationPreview
              observation={observation}
              onExpressionChange={onExpressionChange}
              onSliderChange={onSliderChange}
            />
            <div className="mt-2 flex gap-1">
              <button
                type="button"
                data-unsys-canvas-probe-stamp
                onClick={onStamp}
                className="border border-white/40 px-2 py-1 font-mono text-[10px] uppercase tracking-wider hover:border-white"
              >
                {UNSYS_CANVAS_PROBE_STAMP_LABEL}
              </button>
              <button
                type="button"
                data-unsys-canvas-probe-dismiss
                onClick={onDismiss}
                className="border border-white/20 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white/70 hover:border-white/50"
              >
                {UNSYS_CANVAS_PROBE_DISMISS_LABEL}
              </button>
            </div>
          </div>
        ) : null}
      </form>
    </div>
  );
}
