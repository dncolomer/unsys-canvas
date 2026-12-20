import { describe, expect, it } from "vitest";
import { placeUnsysLaserToolbarSlot } from "@/components/excalidraw-canvas/laser-toolbar-slot";

class FakeEl {
  className: string;
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  nextSibling: FakeEl | null = null;
  classList = {
    contains: (name: string) => this.className.split(/\s+/).includes(name),
  };

  constructor(className = "") {
    this.className = className;
  }

  insertBefore(node: FakeEl, ref: FakeEl) {
    if (ref.parentElement !== this) {
      throw new Error("NotFoundError: Failed to execute 'insertBefore' on 'Node'");
    }
    this.removeChild(node);
    const index = this.children.indexOf(ref);
    this.children.splice(index, 0, node);
    node.parentElement = this;
    this.relink();
  }

  appendChild(node: FakeEl) {
    this.removeChild(node);
    this.children.push(node);
    node.parentElement = this;
    this.relink();
  }

  removeChild(node: FakeEl) {
    const index = this.children.indexOf(node);
    if (index >= 0) this.children.splice(index, 1);
    if (node.parentElement === this) node.parentElement = null;
    this.relink();
  }

  private relink() {
    this.children.forEach((child, i) => {
      child.nextSibling = this.children[i + 1] ?? null;
    });
  }
}

function asEl(node: FakeEl) {
  return node as unknown as HTMLElement;
}

describe("laser toolbar slot placement", () => {
  it("inserts before a direct-child divider", () => {
    const toolbar = new FakeEl("App-toolbar");
    const tool = new FakeEl("ToolIcon");
    const divider = new FakeEl("App-toolbar__divider");
    toolbar.appendChild(tool);
    toolbar.appendChild(divider);
    const slot = new FakeEl();
    placeUnsysLaserToolbarSlot(asEl(toolbar), asEl(slot));
    expect(slot.parentElement).toBe(toolbar);
    expect(slot.nextSibling).toBe(divider);
  });

  it("appends when the divider is nested and would throw insertBefore", () => {
    const toolbar = new FakeEl("App-toolbar");
    const nested = new FakeEl("shapes-section");
    const divider = new FakeEl("App-toolbar__divider");
    toolbar.appendChild(nested);
    nested.appendChild(divider);
    const slot = new FakeEl();
    expect(() => placeUnsysLaserToolbarSlot(asEl(toolbar), asEl(slot))).not.toThrow();
    expect(slot.parentElement).toBe(toolbar);
    expect(toolbar.children.includes(slot)).toBe(true);
  });
});
