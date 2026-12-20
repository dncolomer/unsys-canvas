/**
 * Spatial cognitive lenses: compact probes placed as ghost notes, never a chat wall.
 */
import { formatUnsysCanvasSpatialContext } from "@/lib/work-canvas/work-canvas-spatial-graph";
import type { UnsysCanvasElement } from "@/lib/work-canvas/work-canvas-scene";
import { unsysCanvasWithDomainPrefix } from "@/lib/work-canvas/work-canvas-prompts";

export const UNSYS_CANVAS_LENS_IDS = [
  "poke",
  "lens-first-principles",
  "lens-steelman",
  "lens-falsify",
  "lens-example",
  "crystallize",
  "unpack",
  "fork-ghosts",
  "distill-seed",
  "tension-probe",
] as const;

export type UnsysCanvasLensId = (typeof UNSYS_CANVAS_LENS_IDS)[number];

export const UNSYS_CANVAS_GHOST_COMMAND_IDS = new Set<string>([
  "poke",
  "lens-first-principles",
  "lens-steelman",
  "lens-falsify",
  "lens-example",
  "fork-ghosts",
  "distill-seed",
  "tension-probe",
  "unpack",
]);

export function isUnsysCanvasGhostCommand(id: string | null | undefined): boolean {
  return UNSYS_CANVAS_GHOST_COMMAND_IDS.has(String(id || "").trim());
}

const LENS_PROMPT: Record<UnsysCanvasLensId, string> = {
  poke: [
    "Stress-test the selected claim or arrow.",
    "Return 1 or 2 concrete edge cases or counterexamples.",
    "Each on its own line. No preamble. Do not mention commands or placement.",
  ].join(" "),
  "lens-first-principles": [
    "Read the selected marks from first principles.",
    "Name the primitive facts, then the shortest derivation to the claim.",
    "Two to four short sentences. No lecture.",
  ].join(" "),
  "lens-steelman": [
    "Steelman the strongest opposing reading of the selected marks.",
    "Make that reading as fair and sharp as you can, in two short sentences.",
  ].join(" "),
  "lens-falsify": [
    "What would falsify the selected claim?",
    "Give one observable that would force a rewrite, in one or two sentences.",
  ].join(" "),
  "lens-example": [
    "Give one small worked example of the selected claim or formula.",
    "Keep numbers tiny. Write math as LaTeX. Two to five short lines.",
  ].join(" "),
  crystallize: [
    "Collapse the selected cluster into one crisp anchor sentence the thinker can edit.",
    "Keep the meaning. One or two sentences. No extra topics.",
  ].join(" "),
  unpack: [
    "Explode the selected dense note or formula into its sub-claims and dependencies.",
    "One short line per piece, three to six lines. No numbering commentary.",
  ].join(" "),
  "fork-ghosts": [
    "Fan three brief continuations of the selected marks:",
    "1) What breaks this?",
    "2) Next implication",
    "3) Bridge to another cluster",
    "One or two sentences each, separated by a blank line.",
  ].join(" "),
  "distill-seed": [
    "From the selected region, list open questions and unresolved tensions as a next-session seed.",
    "Three to six short lines. No wrap-up speech.",
  ].join(" "),
  "tension-probe": [
    "Write one Socratic probe, one sentence, about the selected tension.",
    "Do not answer it. Do not mention commands.",
  ].join(" "),
};

export function unsysCanvasLensPrompt(id: string): string {
  return LENS_PROMPT[id as UnsysCanvasLensId] ?? "";
}

export function buildUnsysCanvasLensUserMessage(input: {
  kind: string;
  selectedElements?: readonly UnsysCanvasElement[] | null;
  liveElements?: readonly UnsysCanvasElement[] | null;
  workspace?: unknown;
}): string {
  const live = input.liveElements ?? input.selectedElements ?? [];
  const selected = (input.selectedElements ?? []).map((el) => el.id);
  const body = [
    unsysCanvasLensPrompt(input.kind),
    "",
    formatUnsysCanvasSpatialContext(live, selected),
  ].join("\n");
  return unsysCanvasWithDomainPrefix(body, input.workspace as never);
}
