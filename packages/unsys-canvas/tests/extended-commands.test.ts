import { describe, expect, it } from "vitest";
import {
  commandsForTab,
  emptyUnsysCanvasExtendedPanelState,
  invokeUnsysCanvasExtendedCommand,
  resolveUnsysCanvasOutputRenderer,
  setUnsysCanvasExtendedField,
  validateUnsysCanvasCommandInputs,
  type CommandDef,
  type FieldSpec,
  type ProblemCommandsConfig,
  type UnsysCanvasCommandBridgeResult,
  type UnsysCanvasExtendedCommandDef,
} from "@/lib/extended-commands";
import { readRepo } from "./helpers/surface-source";

const probe: UnsysCanvasExtendedCommandDef = {
  name: "probe",
  label: "Probe",
  tab: "probe",
  inputs: [
    { name: "p", label: "p", type: "number", required: true, min: 0, max: 1 },
    { name: "note", label: "Note", type: "text" },
  ],
  output: { renderer: "auto", keepHistory: true },
};

const ping: UnsysCanvasExtendedCommandDef = {
  name: "ping",
  label: "Ping",
  inputs: [],
};

describe("stable host types", () => {
  it("exports FieldSpec, CommandDef, and ProblemCommandsConfig from the package barrels", () => {
    const index = readRepo("index.ts");
    const core = readRepo("core.ts");
    expect(core).toContain("FieldSpec");
    expect(core).toContain("CommandDef");
    expect(core).toContain("ProblemCommandsConfig");
    expect(index).toContain('export * from "@/core"');
    const spec: FieldSpec = { name: "p", label: "p", type: "number", min: 0, max: 1 };
    const command: CommandDef = { name: "probe", label: "Probe", inputs: [spec], tab: "probe" };
    const config: ProblemCommandsConfig = {
      sidePanel: { tabs: [{ id: "probe", label: "probe" }] },
      commands: [command],
    };
    expect(config.commands[0]?.name).toBe("probe");
  });

  it("does not mix Extended Commands into the LLM command registry", () => {
    const registry = readRepo("lib/work-canvas/command-registry.ts");
    expect(registry).not.toContain("commandsConfig");
    expect(registry).not.toContain("commandBridge");
    expect(registry).not.toContain("ProblemCommandsConfig");
    expect(readRepo("UnsysCanvas.tsx")).toContain("commandsConfig");
    expect(readRepo("components/session-view/extended-commands-panel.tsx")).toContain("sidepanel.");
  });
});

describe("extended command field validation", () => {
  it("rejects numbers outside bounds with a between-message", () => {
    const errors = validateUnsysCanvasCommandInputs(probe, { p: 1.4, note: "x" });
    expect(errors.p).toBe("must be between 0 and 1");
    expect(errors.note).toBeUndefined();
  });

  it("requires missing required fields", () => {
    expect(validateUnsysCanvasCommandInputs(probe, { p: "", note: "" }).p).toBe("is required");
  });

  it("accepts a number in range", () => {
    expect(validateUnsysCanvasCommandInputs(probe, { p: "0.25" })).toEqual({});
  });
});

describe("extended command panel state", () => {
  it("keeps LLM commands separate and groups host commands by tab", () => {
    expect(commandsForTab([probe, ping], "probe").map((c) => c.name)).toEqual(["probe"]);
    expect(commandsForTab([probe, ping], "commands").map((c) => c.name)).toEqual(["ping"]);
  });

  it("does not call the bridge on invalid client input", async () => {
    const calls: unknown[] = [];
    const state = setUnsysCanvasExtendedField(
      emptyUnsysCanvasExtendedPanelState([probe]),
      "probe",
      "p",
      2,
    );
    const ran = await invokeUnsysCanvasExtendedCommand({
      command: probe,
      state,
      bridge: async (req) => {
        calls.push(req);
        return { invocation_id: req.invocation_id, status: "ok" };
      },
    });
    expect(calls).toHaveLength(0);
    expect(ran.result.status).toBe("invalid_input");
    expect(ran.result.fieldErrors?.p).toBe("must be between 0 and 1");
    expect(ran.state.log).toHaveLength(0);
  });

  it("prepends handler output to the log and never treats it as scene data", async () => {
    let state = setUnsysCanvasExtendedField(
      emptyUnsysCanvasExtendedPanelState([probe]),
      "probe",
      "p",
      0.4,
    );
    const bridge = async (req: { invocation_id: string; inputs: Record<string, unknown> }) =>
      ({
        invocation_id: req.invocation_id,
        status: "ok" as const,
        output: { surprise: req.inputs.p },
      }) satisfies UnsysCanvasCommandBridgeResult;
    const first = await invokeUnsysCanvasExtendedCommand({
      command: probe,
      state,
      bridge,
      invocationId: "inv-1",
      now: new Date("2026-01-01T00:00:00.000Z"),
    });
    const second = await invokeUnsysCanvasExtendedCommand({
      command: probe,
      state: first.state,
      bridge,
      invocationId: "inv-2",
      now: new Date("2026-01-01T00:00:01.000Z"),
    });
    expect(second.state.log.map((item) => item.invocation_id)).toEqual(["inv-2", "inv-1"]);
    expect(second.state.log[0]?.output).toEqual({ surprise: 0.4 });
    expect(resolveUnsysCanvasOutputRenderer(probe, { surprise: 0.4 })).toBe("key_values");
    expect(resolveUnsysCanvasOutputRenderer(probe, { a: 0.2, b: 0.8 })).toBe("readout_bars");
  });

  it("honours maxInvocations on the client", async () => {
    const limited: UnsysCanvasExtendedCommandDef = {
      ...ping,
      limits: { maxInvocations: 1 },
    };
    const first = await invokeUnsysCanvasExtendedCommand({
      command: limited,
      state: emptyUnsysCanvasExtendedPanelState([limited]),
      bridge: async (req) => ({ invocation_id: req.invocation_id, status: "ok", output: "ok" }),
    });
    const second = await invokeUnsysCanvasExtendedCommand({
      command: limited,
      state: first.state,
      bridge: async (req) => ({ invocation_id: req.invocation_id, status: "ok", output: "again" }),
    });
    expect(second.result.status).toBe("limit_reached");
    expect(second.state.log[0]?.status).toBe("limit_reached");
  });
});
