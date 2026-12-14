"use client";

import { useMemo, useState } from "react";
import {
  commandsForTab,
  emptyUnsysCanvasExtendedPanelState,
  invokeUnsysCanvasExtendedCommand,
  setUnsysCanvasExtendedField,
  type UnsysCanvasCommandLogEntry,
  type UnsysCanvasExtendedCommandDef,
  type UnsysCanvasFieldSpec,
} from "@/lib/extended-commands";
import { useExtendedCommands } from "@/components/session-view/extended-commands-context";

export function ExtendedCommandsPanel({ tabId }: { tabId: string }) {
  const { config, bridge, boardId, actor } = useExtendedCommands();
  const commands = useMemo(
    () => commandsForTab(config?.commands ?? [], tabId),
    [config?.commands, tabId],
  );
  const [state, setState] = useState(() => emptyUnsysCanvasExtendedPanelState(config?.commands ?? []));
  const stateRef = { current: state };
  stateRef.current = state;

  if (!config || !commands.length) return null;

  return (
    <div data-unsys-canvas-extended-commands={tabId} className="flex min-h-0 flex-col">
      <div className="flex flex-col gap-2 px-1.5 pb-2 pt-1">
        {commands.map((command) => (
          <ExtendedCommandCard
            key={command.name}
            command={command}
            values={state.values[command.name] ?? {}}
            errors={state.errors[command.name] ?? {}}
            busy={Boolean(state.busy[command.name])}
            disabled={!bridge}
            onField={(field, value) => {
              setState((current) => setUnsysCanvasExtendedField(current, command.name, field, value));
            }}
            onRun={async () => {
              if (!bridge) return;
              setState((current) => ({
                ...current,
                busy: { ...current.busy, [command.name]: true },
              }));
              try {
                const next = await invokeUnsysCanvasExtendedCommand({
                  command,
                  state: stateRef.current,
                  bridge,
                  boardId,
                  actor,
                });
                setState((current) => ({
                  ...next.state,
                  busy: { ...current.busy, [command.name]: false },
                }));
              } catch {
                setState((current) => ({
                  ...current,
                  busy: { ...current.busy, [command.name]: false },
                }));
              }
            }}
          />
        ))}
      </div>
      <ExtendedCommandLog entries={state.log} />
    </div>
  );
}

function ExtendedCommandCard({
  command,
  values,
  errors,
  busy,
  disabled,
  onField,
  onRun,
}: {
  command: UnsysCanvasExtendedCommandDef;
  values: Record<string, unknown>;
  errors: Record<string, string>;
  busy: boolean;
  disabled: boolean;
  onField: (field: string, value: unknown) => void;
  onRun: () => void;
}) {
  const plain = command.inputs.length === 0;
  return (
    <section
      data-unsys-canvas-extended-command={command.name}
      className="border border-white/25 px-1.5 py-1.5"
    >
      <div className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
        {command.label}
      </div>
      {command.description ? (
        <p className="mb-1 font-mono text-[10px] leading-snug text-white/60">{command.description}</p>
      ) : null}
      {plain
        ? null
        : command.inputs.map((field) => (
            <ExtendedCommandField
              key={field.name}
              command={command}
              field={field}
              value={values[field.name]}
              error={errors[field.name]}
              onChange={(value) => onField(field.name, value)}
            />
          ))}
      <button
        type="button"
        data-unsys-canvas-control={`sidepanel.${command.name}.run`}
        aria-label={`${command.label} run`}
        disabled={disabled || busy}
        onClick={onRun}
        className="mt-1 w-full border border-white/50 bg-black px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:border-white hover:bg-neutral-950 disabled:cursor-not-allowed disabled:border-neutral-800 disabled:text-neutral-600"
      >
        {busy ? "Running" : "Run"}
      </button>
    </section>
  );
}

function controlId(command: UnsysCanvasExtendedCommandDef, field: UnsysCanvasFieldSpec) {
  return `sidepanel.${command.name}.${field.name}`;
}

function ExtendedCommandField({
  command,
  field,
  value,
  error,
  onChange,
}: {
  command: UnsysCanvasExtendedCommandDef;
  field: UnsysCanvasFieldSpec;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}) {
  const name = controlId(command, field);
  const label = `${command.label} ${field.label}`;
  const fieldClass =
    "w-full border border-white/30 bg-black px-1.5 py-1 font-mono text-[11px] text-white";
  return (
    <label className="mb-1 flex flex-col gap-0.5 font-mono text-[10px] uppercase tracking-wider text-white/70">
      <span>{field.label}</span>
      {field.type === "text" ? (
        <input
          data-unsys-canvas-control={name}
          aria-label={label}
          className={fieldClass}
          placeholder={field.placeholder}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
      {field.type === "number" ? (
        <input
          type="number"
          data-unsys-canvas-control={name}
          aria-label={label}
          className={fieldClass}
          min={field.min}
          max={field.max}
          step={field.step}
          value={value === "" || value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value === "" ? "" : event.target.value)}
        />
      ) : null}
      {field.type === "choice" ? (
        <select
          data-unsys-canvas-control={name}
          aria-label={label}
          className={fieldClass}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}
      {field.type === "toggle" ? (
        <input
          type="checkbox"
          data-unsys-canvas-control={name}
          aria-label={label}
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
        />
      ) : null}
      {field.type === "rows" ? (
        <RowsEditor command={command} field={field} value={value} onChange={onChange} />
      ) : null}
      {error ? (
        <span data-unsys-canvas-field-error={field.name} className="normal-case tracking-normal text-red-300">
          {error}
        </span>
      ) : null}
    </label>
  );
}

function RowsEditor({
  command,
  field,
  value,
  onChange,
}: {
  command: UnsysCanvasExtendedCommandDef;
  field: UnsysCanvasFieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const rows = Array.isArray(value) ? value : [];
  const columns = field.columns ?? [];
  return (
    <div data-unsys-canvas-control={controlId(command, field)} className="flex flex-col gap-1">
      {rows.map((row, index) => (
        <div key={index} className="flex flex-col gap-0.5 border border-white/15 p-1">
          {columns.map((column) => (
            <input
              key={column.name}
              data-unsys-canvas-control={`sidepanel.${command.name}.${field.name}.${index}.${column.name}`}
              aria-label={`${command.label} ${field.label} ${index + 1} ${column.label}`}
              className="w-full border border-white/30 bg-black px-1 py-0.5 font-mono text-[11px] text-white"
              placeholder={column.label}
              value={
                row && typeof row === "object"
                  ? String((row as Record<string, unknown>)[column.name] ?? "")
                  : ""
              }
              onChange={(event) => {
                const next = rows.map((item, i) =>
                  i === index
                    ? { ...(typeof item === "object" && item ? item : {}), [column.name]: event.target.value }
                    : item,
                );
                onChange(next);
              }}
            />
          ))}
          <button
            type="button"
            className="self-end font-mono text-[10px] uppercase text-white/50"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="border border-white/20 px-1 py-0.5 font-mono text-[10px] uppercase text-white/70"
        onClick={() => onChange([...rows, {}])}
      >
        Add row
      </button>
    </div>
  );
}

function ExtendedCommandLog({ entries }: { entries: UnsysCanvasCommandLogEntry[] }) {
  if (!entries.length) return null;
  return (
    <ol
      data-unsys-canvas-command-log
      className="flex max-h-40 flex-col gap-1 overflow-y-auto border-t border-white/20 px-1.5 py-1.5"
    >
      {entries.map((entry) => (
        <li
          key={entry.invocation_id}
          data-unsys-canvas-command-log-entry={entry.command}
          aria-label={`${entry.label} output`}
          className="border border-white/15 px-1.5 py-1 font-mono text-[10px] text-white/85"
        >
          <div className="mb-0.5 uppercase tracking-wider text-white/50">
            {entry.label} · {entry.status}
          </div>
          <CommandOutput entry={entry} />
        </li>
      ))}
    </ol>
  );
}

function CommandOutput({ entry }: { entry: UnsysCanvasCommandLogEntry }) {
  const output = entry.output;
  if (entry.status !== "ok") {
    const err = entry.fieldErrors ? Object.values(entry.fieldErrors).join("; ") : entry.status;
    return <div>{err}</div>;
  }
  if (entry.renderer === "key_values" && output && typeof output === "object" && !Array.isArray(output)) {
    return (
      <dl>
        {Object.entries(output as Record<string, unknown>).map(([key, value]) => (
          <div key={key} className="flex gap-1">
            <dt className="text-white/50">{key}</dt>
            <dd>{String(value)}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (entry.renderer === "table" && Array.isArray(output)) {
    const rows = output.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
    const cols = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    return (
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {cols.map((col) => (
              <th key={col} className="border border-white/20 px-1 text-left">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {cols.map((col) => (
                <td key={col} className="border border-white/20 px-1">
                  {String(row[col] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (entry.renderer === "readout_bars" && output && typeof output === "object" && !Array.isArray(output)) {
    return (
      <div className="flex flex-col gap-1">
        {Object.entries(output as Record<string, unknown>).map(([key, value]) => {
          const n = typeof value === "number" ? Math.max(0, Math.min(1, value)) : 0;
          return (
            <div key={key}>
              <div className="flex justify-between text-white/60">
                <span>{key}</span>
                <span>{n}</span>
              </div>
              <div className="h-1 bg-white/15">
                <div className="h-1 bg-white" style={{ width: `${n * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (typeof output === "string") return <div className="whitespace-pre-wrap">{output}</div>;
  try {
    return <div className="whitespace-pre-wrap">{JSON.stringify(output, null, 2)}</div>;
  } catch {
    return <div>{String(output)}</div>;
  }
}
