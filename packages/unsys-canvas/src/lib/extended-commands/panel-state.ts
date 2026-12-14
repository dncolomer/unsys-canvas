import type {
  UnsysCanvasCommandBridge,
  UnsysCanvasCommandBridgeActor,
  UnsysCanvasCommandBridgeResult,
  UnsysCanvasCommandLogEntry,
  UnsysCanvasExtendedCommandDef,
  UnsysCanvasExtendedOutputRenderer,
} from "@/lib/extended-commands/types";
import {
  coerceUnsysCanvasCommandInputs,
  defaultUnsysCanvasCommandInputs,
  validateUnsysCanvasCommandInputs,
} from "@/lib/extended-commands/validate";

export type UnsysCanvasExtendedCommandUsage = {
  count: number;
  lastAt: number;
};

export type UnsysCanvasExtendedPanelState = {
  values: Record<string, Record<string, unknown>>;
  errors: Record<string, Record<string, string>>;
  log: UnsysCanvasCommandLogEntry[];
  usage: Record<string, UnsysCanvasExtendedCommandUsage>;
  busy: Record<string, boolean>;
};

export function emptyUnsysCanvasExtendedPanelState(
  commands: readonly UnsysCanvasExtendedCommandDef[] = [],
): UnsysCanvasExtendedPanelState {
  const values: Record<string, Record<string, unknown>> = {};
  for (const command of commands) {
    values[command.name] = defaultUnsysCanvasCommandInputs(command);
  }
  return { values, errors: {}, log: [], usage: {}, busy: {} };
}

export function setUnsysCanvasExtendedField(
  state: UnsysCanvasExtendedPanelState,
  command: string,
  field: string,
  value: unknown,
): UnsysCanvasExtendedPanelState {
  const current = state.values[command] ?? {};
  const errors = { ...(state.errors[command] ?? {}) };
  delete errors[field];
  return {
    ...state,
    values: { ...state.values, [command]: { ...current, [field]: value } },
    errors: { ...state.errors, [command]: errors },
  };
}

export function clientLimitReached(
  command: UnsysCanvasExtendedCommandDef,
  usage: UnsysCanvasExtendedCommandUsage | undefined,
  nowMs: number,
): boolean {
  const max = command.limits?.maxInvocations;
  if (max != null && (usage?.count ?? 0) >= max) return true;
  const cooldownS = command.limits?.cooldownS;
  if (cooldownS != null && usage?.lastAt) {
    if (nowMs - usage.lastAt < cooldownS * 1000) return true;
  }
  return false;
}

function newInvocationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `inv-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function resolveUnsysCanvasOutputRenderer(
  command: UnsysCanvasExtendedCommandDef,
  output: unknown,
): UnsysCanvasExtendedOutputRenderer {
  const requested = command.output?.renderer ?? "auto";
  if (requested !== "auto") return requested;
  if (typeof output === "string" || typeof output === "number" || output == null) return "text";
  if (Array.isArray(output)) {
    if (output.every((row) => row && typeof row === "object" && !Array.isArray(row))) return "table";
    return "text";
  }
  if (output && typeof output === "object") {
    const values = Object.values(output as Record<string, unknown>);
    if (
      values.length > 1 &&
      values.every((value) => typeof value === "number" && value >= 0 && value <= 1)
    ) {
      return "readout_bars";
    }
    return "key_values";
  }
  return "text";
}

export function prependCommandLog(
  log: UnsysCanvasCommandLogEntry[],
  entry: UnsysCanvasCommandLogEntry,
  keepHistory: boolean,
): UnsysCanvasCommandLogEntry[] {
  if (!keepHistory) {
    return [entry, ...log.filter((item) => item.command !== entry.command)];
  }
  return [entry, ...log];
}

export async function invokeUnsysCanvasExtendedCommand(input: {
  command: UnsysCanvasExtendedCommandDef;
  state: UnsysCanvasExtendedPanelState;
  bridge: UnsysCanvasCommandBridge;
  boardId?: string | null;
  actor?: UnsysCanvasCommandBridgeActor;
  now?: Date;
  invocationId?: string;
}): Promise<{
  state: UnsysCanvasExtendedPanelState;
  result: UnsysCanvasCommandBridgeResult;
}> {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const command = input.command;
  const values = coerceUnsysCanvasCommandInputs(
    command,
    input.state.values[command.name] ?? defaultUnsysCanvasCommandInputs(command),
  );
  const fieldErrors = validateUnsysCanvasCommandInputs(command, values);
  if (Object.keys(fieldErrors).length) {
    const result: UnsysCanvasCommandBridgeResult = {
      invocation_id: input.invocationId ?? newInvocationId(),
      status: "invalid_input",
      fieldErrors,
    };
    return {
      result,
      state: {
        ...input.state,
        values: { ...input.state.values, [command.name]: values },
        errors: { ...input.state.errors, [command.name]: fieldErrors },
      },
    };
  }

  const usage = input.state.usage[command.name];
  if (clientLimitReached(command, usage, nowMs)) {
    const result: UnsysCanvasCommandBridgeResult = {
      invocation_id: input.invocationId ?? newInvocationId(),
      status: "limit_reached",
    };
    const entry = logEntry(command, result, now.toISOString(), undefined);
    return {
      result,
      state: {
        ...input.state,
        values: { ...input.state.values, [command.name]: values },
        errors: { ...input.state.errors, [command.name]: {} },
        log: prependCommandLog(input.state.log, entry, command.output?.keepHistory !== false),
      },
    };
  }

  const invocation_id = input.invocationId ?? newInvocationId();
  const result = await input.bridge({
    command: command.name,
    invocation_id,
    board_id: input.boardId ?? undefined,
    actor: input.actor,
    inputs: values,
    client_time: now.toISOString(),
  });

  const nextErrors = result.status === "invalid_input" ? (result.fieldErrors ?? {}) : {};
  const entry = logEntry(command, result, now.toISOString(), result.output);
  return {
    result,
    state: {
      ...input.state,
      values: { ...input.state.values, [command.name]: values },
      errors: { ...input.state.errors, [command.name]: nextErrors },
      usage: {
        ...input.state.usage,
        [command.name]: {
          count: (usage?.count ?? 0) + 1,
          lastAt: nowMs,
        },
      },
      log: prependCommandLog(input.state.log, entry, command.output?.keepHistory !== false),
    },
  };
}

function logEntry(
  command: UnsysCanvasExtendedCommandDef,
  result: UnsysCanvasCommandBridgeResult,
  client_time: string,
  output: unknown,
): UnsysCanvasCommandLogEntry {
  return {
    invocation_id: result.invocation_id,
    command: command.name,
    label: command.label,
    status: result.status,
    output,
    fieldErrors: result.fieldErrors,
    renderer: resolveUnsysCanvasOutputRenderer(command, output),
    client_time,
  };
}

export function commandsForTab(
  commands: readonly UnsysCanvasExtendedCommandDef[],
  tabId: string,
): UnsysCanvasExtendedCommandDef[] {
  return commands.filter((command) => (command.tab || "commands") === tabId);
}
