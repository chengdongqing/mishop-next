// @vitest-environment jsdom
import { expect, it } from "vite-plus/test";
import { materialPaint, RetainedSvgLayer } from "render-lattice/svg";

it("squares each 8-bit relief slope without duplicating its filter input", () => {
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  materialPaint(defs, "test", { type: "deboss", depth: 90, roughness: 70 }, undefined, 104);
  for (const axis of ["X", "Y"]) {
    const square = defs.querySelector(`[result="square${axis}"]`)!;
    expect(square.getAttribute("in")).toBe("abs" + axis);
    expect(square.hasAttribute("in2")).toBe(false);
    const table = square.firstElementChild!.getAttribute("tableValues")!.split(" ").map(Number);
    expect(table).toHaveLength(256);
    table.forEach((v, i) =>
      expect(Math.floor(Math.fround(v) * 255)).toBe(Math.round((i * i) / 255)),
    );
  }
});

it("retains material definitions across edits and ignores superseded text", async () => {
  const ns = "http://www.w3.org/2000/svg";
  const host = document.createElementNS(ns, "g");
  const layer = new RetainedSvgLayer<string>(host);
  const defs = document.createElementNS(ns, "defs");
  const material = {
    key: "deboss",
    defs,
    paint: materialPaint(defs, "test", { type: "deboss" }, undefined, 104),
  };
  const text = (value: string) => {
    const node = document.createElementNS(ns, "text");
    node.textContent = value;
    return node;
  };
  await layer.update("A", Object.is, async () => ({ node: text("A"), material }));
  let finish!: () => void;
  const stale = layer.update("B", Object.is, async () => {
    await new Promise<void>((resolve) => {
      finish = resolve;
    });
    return { node: text("B") };
  });
  await layer.update("中国", Object.is, async (_, previous) => ({
    node: text("中国"),
    material: previous?.material,
  }));
  finish();
  await stale;
  expect(host.firstElementChild).toBe(defs);
  expect(host.lastElementChild?.textContent).toBe("中国");
  layer.clear();
  expect(host.childElementCount).toBe(0);
});

it("patches same-shape native text in place, retaining the referenced SVG tree", async () => {
  const ns = "http://www.w3.org/2000/svg";
  const host = document.createElementNS(ns, "g");
  const layer = new RetainedSvgLayer<string>(host);
  const prepare = (value: string, x: number, multiline = false) => {
    const group = document.createElementNS(ns, "g");
    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", String(x));
    text.textContent = value;
    group.append(text);
    if (multiline) group.append(text.cloneNode(true));
    return { node: group, retainText: true };
  };
  await layer.update("A", Object.is, async () => prepare("A", 10));
  const old = host.firstElementChild!;
  const oldText = old.firstElementChild!;
  await layer.update("中国", Object.is, async () => prepare("中国", 20));
  expect(host.firstElementChild).toBe(old);
  expect(old.firstElementChild).toBe(oldText);
  expect(oldText.getAttribute("x")).toBe("20");
  expect(oldText.textContent).toBe("中国");
  await layer.update("line", Object.is, async () => prepare("line", 20, true));
  expect(host.firstElementChild).not.toBe(old);
  expect(host.querySelectorAll("text")).toHaveLength(2);
});

it("renders the three procedural finishes as native SVG and reacts to lighting", () => {
  const render = (type: "brushed" | "titanium" | "holographic", angle: number) => {
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const paint = materialPaint(
      defs,
      "surface",
      { type, intensity: 100 },
      { angle, elevation: 45 },
      84,
    );
    expect(paint.fill).toBe("url(#surface-surface)");
    expect(paint.opacity).toBe(1);
    expect(defs.querySelector("image,foreignObject,canvas")).toBeNull();
    expect(defs.querySelector("feTurbulence")).not.toBeNull();
    return Array.from(defs.querySelectorAll("stop"), (stop) =>
      stop.getAttribute("stop-color"),
    ).join(",");
  };
  const types = ["brushed", "titanium", "holographic"] as const;
  const signatures = types.map((type) => {
    const first = render(type, 30);
    expect(render(type, 160)).not.toBe(first);
    return first;
  });
  expect(new Set(signatures).size).toBe(3);
});

it("renders free material with independent colour, signed relief and reflection", () => {
  function render(depth: number, metallic: number, iridescence: number) {
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    materialPaint(
      defs,
      "custom",
      {
        type: "custom",
        color: "#808080",
        depth,
        metallic,
        iridescence,
        texture: 0,
        intensity: 100,
      },
      undefined,
      84,
    );
    expect(defs.querySelector("image,canvas,foreignObject")).toBeNull();
    return {
      colors: [...defs.querySelectorAll("stop")].map((stop) => stop.getAttribute("stop-color")),
      dx: Number(defs.querySelector("feOffset")!.getAttribute("dx")),
    };
  }
  const flat = render(0, 0, 0);
  expect(new Set(flat.colors)).toEqual(new Set(["#808080"]));
  expect(render(50, 100, 0).colors).not.toEqual(flat.colors);
  expect(render(50, 0, 100).colors).not.toEqual(flat.colors);
  expect(render(-50, 0, 0).dx).toBeCloseTo(-render(50, 0, 0).dx);
});
