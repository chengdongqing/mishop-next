// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vite-plus/test";
import { identityMockupPerspective, mockupHomography } from "render-lattice/core";
import type { BoundingRect, Point } from "@pod/types/common";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import { PerspectiveControl } from "./PerspectiveControl";

function pointer(target: EventTarget, type: string, point: Point) {
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, button: 0, clientX: point.x, clientY: point.y }),
  );
}
function screen(rect: BoundingRect, zoom: number, point: Point): Point {
  const angle = (rect.angle * Math.PI) / 180;
  const cx = rect.width / 2,
    cy = rect.height / 2;
  const x = point.x - cx,
    y = point.y - cy;
  return {
    x: (rect.left + cx + x * Math.cos(angle) - y * Math.sin(angle)) * zoom,
    y: (rect.top + cy + x * Math.sin(angle) + y * Math.cos(angle)) * zoom,
  };
}

it.each([
  [0, 1],
  [37, 1.35],
  [-37, 0.8],
  [90, 2],
])(
  "moves the perspective corner under the pointer at %s degrees and zoom %s",
  async (angle, zoom) => {
    const rect: BoundingRect = { left: 30, top: 40, width: 120, height: 90, angle };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const changes: IPerspectiveTransform[] = [];
    function Harness() {
      const [transform, setTransform] = useState(
        identityMockupPerspective(rect.width, rect.height),
      );
      return (
        <div>
          <PerspectiveControl
            transform={transform}
            containerRect={rect}
            zoom={zoom}
            onChange={(next) => {
              changes.push(next);
              setTransform(next);
            }}
          />
        </div>
      );
    }
    const start = { x: 120, y: 0 };
    const first = { x: 108, y: 12 };
    const second = { x: 100, y: 20 };
    try {
      await act(async () => root.render(<Harness />));
      const handle = host.querySelector<HTMLElement>('[data-editor-perspective-point="tr"]')!;
      expect(handle).toBeTruthy();
      await act(async () => {
        pointer(handle, "mousedown", screen(rect, zoom, start));
        pointer(document, "mousemove", screen(rect, zoom, first));
        pointer(document, "mousemove", screen(rect, zoom, second));
        pointer(document, "mouseup", screen(rect, zoom, second));
      });
      const result = changes.at(-1)!;
      expect(result.tr.x).toBeCloseTo(second.x, 0);
      expect(result.tr.y).toBeCloseTo(second.y, 0);
      expect(result.tl).toEqual({ x: 0, y: 0 });
      expect(result.br).toEqual({ x: 120, y: 90 });
      const actual = screen(rect, zoom, result.tr);
      const wanted = screen(rect, zoom, second);
      expect(Math.hypot(actual.x - wanted.x, actual.y - wanted.y)).toBeLessThan(1.1);
      expect(() => mockupHomography(rect.width, rect.height, result)).not.toThrow();

      const third = { x: 110, y: 8 };
      await act(async () => {
        pointer(handle, "mousedown", screen(rect, zoom, result.tr));
        pointer(document, "mousemove", screen(rect, zoom, { x: -70, y: 100 }));
        pointer(document, "mousemove", screen(rect, zoom, third));
        pointer(document, "mouseup", screen(rect, zoom, third));
      });
      expect(changes.at(-1)!.tr.x).toBeCloseTo(third.x, 0);
      expect(changes.at(-1)!.tr.y).toBeCloseTo(third.y, 0);
      expect(changes).toHaveLength(3); // crossed quad was rejected without discarding future valid moves
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  },
);

it("does not replace a valid zero-valued projected corner with the initial width", async () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const transform = {
    tl: { x: -120, y: 0 },
    tr: { x: 0, y: 0 },
    bl: { x: -120, y: 90 },
    br: { x: 0, y: 90 },
  };
  try {
    await act(async () =>
      root.render(
        <PerspectiveControl
          transform={transform}
          containerRect={{ left: 0, top: 0, width: 120, height: 90, angle: 0 }}
          zoom={2}
          onChange={() => {}}
        />,
      ),
    );
    expect(
      host.querySelector<HTMLElement>('[data-editor-perspective-point="tr"]')?.style.left,
    ).toBe("0px");
    expect(
      host.querySelector<HTMLElement>('[data-editor-perspective-point="br"]')?.style.left,
    ).toBe("0px");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("drags the curved top and bottom midpoints independently under rotated/zoomed SVG controls", async () => {
  const rect = { left: 30, top: 40, width: 120, height: 90, angle: 25 },
    zoom = 1.4;
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const initial = { ...identityMockupPerspective(120, 90), curvature: 85 };
  let actual: IPerspectiveTransform = initial;
  function Harness() {
    const [value, set] = useState<IPerspectiveTransform>(initial);
    return (
      <div>
        <PerspectiveControl
          transform={value}
          containerRect={rect}
          zoom={zoom}
          onChange={(v) => {
            actual = v;
            set(v);
          }}
        />
      </div>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    const top = host.querySelector('[data-editor-curve-handle="bendTop"]')!;
    const bottom = host.querySelector('[data-editor-curve-handle="bendBottom"]')!;
    expect(top).toBeTruthy();
    expect(bottom).toBeTruthy();
    await act(async () => {
      pointer(top, "mousedown", screen(rect, zoom, { x: 60, y: 0 }));
      pointer(document, "mousemove", screen(rect, zoom, { x: 60, y: 18 }));
      pointer(document, "mouseup", screen(rect, zoom, { x: 60, y: 18 }));
    });
    expect(actual.bendTop).toBeCloseTo(20, 0);
    expect(actual.bendBottom).toBeUndefined();
    await act(async () => {
      pointer(bottom, "mousedown", screen(rect, zoom, { x: 60, y: 90 }));
      pointer(document, "mousemove", screen(rect, zoom, { x: 60, y: 72 }));
      pointer(document, "mouseup", screen(rect, zoom, { x: 60, y: 72 }));
    });
    expect(actual.bendTop).toBeCloseTo(20, 0);
    expect(actual.bendBottom).toBeCloseTo(-20, 0);
    expect(actual.curvature).toBe(85);
    expect(actual.tr).toEqual(initial.tr);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
