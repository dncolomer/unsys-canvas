import {
  convertToExcalidrawElements,
  serializeUnsysCanvasScene,
  type UnsysCanvasElement,
  type UnsysCanvasScene,
} from "@/lib/work-canvas/work-canvas";

export function sceneOf(elements: UnsysCanvasElement[]): UnsysCanvasScene {
  return serializeUnsysCanvasScene({ elements, appState: {}, files: {} });
}

function box(x: number, y: number, w: number, h: number, text?: string, type = "rectangle") {
  return convertToExcalidrawElements([
    { type, x, y, width: w, height: h, ...(text ? { label: { text } } : {}) } as never,
  ]);
}

function arrow(x: number, y: number, dx: number, dy: number) {
  return convertToExcalidrawElements([
    {
      type: "arrow",
      x,
      y,
      width: dx,
      height: dy,
      points: [
        [0, 0],
        [dx, dy],
      ],
    } as never,
  ])[0]!;
}

function bind(a: UnsysCanvasElement, from: UnsysCanvasElement | null, to: UnsysCanvasElement | null) {
  if (from) {
    a.startBinding = { elementId: from.id, focus: 0, gap: 4 };
    from.boundElements = [...(from.boundElements ?? []), { id: a.id, type: "arrow" }];
  }
  if (to) {
    a.endBinding = { elementId: to.id, focus: 0, gap: 4 };
    to.boundElements = [...(to.boundElements ?? []), { id: a.id, type: "arrow" }];
  }
}

/** Daniel's screenshot: a hand-drawn rectangle with text inside near its top, and an arrow out of it, down-right. */
export function rectTextArrow(): UnsysCanvasElement[] {
  const [rect, label] = box(120, 90, 230, 120, "hgjhgjhghjhgj");
  // Hand-placed: the text sits near the top of the rectangle, not centred.
  label!.y = rect!.y + 14;
  label!.verticalAlign = "top";
  // The arrow starts at the bottom-right corner and was never bound.
  const a = arrow(rect!.x + rect!.width - 6, rect!.y + rect!.height + 2, 84, 77);
  return [rect!, label!, a];
}

/** Three loose text lines with ragged left edges and uneven gaps. */
export function freeLines(): UnsysCanvasElement[] {
  return [
    ...convertToExcalidrawElements([
      { type: "text", text: "Start from the question", x: 60, y: 40 },
      { type: "text", text: "Write what is known", x: 71, y: 82 },
      { type: "text", text: "Then try one small example", x: 55, y: 150 },
    ]),
  ];
}

/** Three boxes in a loose row, two arrows between them. Second arrow is bound, first is not. */
export function threeBoxes(): UnsysCanvasElement[] {
  const [a, aLabel] = box(60, 100, 150, 70, "Idea");
  const [b, bLabel] = box(255, 112, 170, 80, "Try it");
  const [c, cLabel] = box(520, 96, 140, 66, "Result");
  const a1 = arrow(a!.x + a!.width + 3, a!.y + 36, 42, 12);
  const a2 = arrow(b!.x + b!.width + 4, b!.y + 40, 88, -14);
  bind(a2, b!, c!);
  return [a!, aLabel!, b!, bLabel!, c!, cLabel!, a1, a2];
}

/** A math note written by hand, in one text and one boxed line. */
export function mathNote(): UnsysCanvasElement[] {
  const [rect, label] = box(80, 220, 260, 90, "x^2 + 1/2 = 3");
  const text = convertToExcalidrawElements([
    { type: "text", text: "Solve for x  where  x>0", x: 86, y: 130 },
  ])[0]!;
  return [text, rect!, label!];
}
