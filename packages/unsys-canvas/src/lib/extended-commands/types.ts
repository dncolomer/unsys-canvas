export type UnsysCanvasFieldType = "number" | "text" | "choice" | "rows" | "toggle";

export type UnsysCanvasFieldSpec = {
  name: string;
  label: string;
  type: UnsysCanvasFieldType;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  options?: readonly { value: string; label: string }[];
  columns?: readonly UnsysCanvasFieldSpec[];
  default?: unknown;
};

export type UnsysCanvasExtendedOutputRenderer =
  | "auto"
  | "text"
  | "key_values"
  | "table"
  | "readout_bars";

export type UnsysCanvasExtendedCommandDef = {
  name: string;
  label: string;
  description?: string;
  inputs: UnsysCanvasFieldSpec[];
  tab?: string;
  output?: { renderer?: UnsysCanvasExtendedOutputRenderer; keepHistory?: boolean };
  limits?: { maxInvocations?: number; cooldownS?: number };
};

export type UnsysCanvasCommandsConfig = {
  sidePanel?: { tabs?: { id: string; label: string }[] };
  commands: UnsysCanvasExtendedCommandDef[];
};

export type UnsysCanvasCommandBridgeActor = {
  type?: string;
  id: string;
  label?: string;
};

export type UnsysCanvasCommandBridgeRequest = {
  command: string;
  invocation_id: string;
  board_id?: string;
  actor?: UnsysCanvasCommandBridgeActor;
  inputs: Record<string, unknown>;
  client_time: string;
};

export type UnsysCanvasCommandBridgeStatus =
  | "ok"
  | "invalid_input"
  | "limit_reached"
  | "handler_error";

export type UnsysCanvasCommandBridgeResult = {
  invocation_id: string;
  status: UnsysCanvasCommandBridgeStatus;
  output?: unknown;
  fieldErrors?: Record<string, string>;
  trace_seq?: number;
};

export type UnsysCanvasCommandBridge = (
  req: UnsysCanvasCommandBridgeRequest,
) => Promise<UnsysCanvasCommandBridgeResult>;

export type UnsysCanvasCommandLogEntry = {
  invocation_id: string;
  command: string;
  label: string;
  status: UnsysCanvasCommandBridgeStatus;
  output?: unknown;
  fieldErrors?: Record<string, string>;
  renderer: UnsysCanvasExtendedOutputRenderer;
  client_time: string;
};

export const UNSYS_CANVAS_COMMANDS_TAB_ID = "commands";

/** Spec names for host apps (OpenLesson, Battleground). */
export type FieldSpec = UnsysCanvasFieldSpec;
export type FieldType = UnsysCanvasFieldType;
export type CommandDef = UnsysCanvasExtendedCommandDef;
export type ProblemCommandsConfig = UnsysCanvasCommandsConfig;
