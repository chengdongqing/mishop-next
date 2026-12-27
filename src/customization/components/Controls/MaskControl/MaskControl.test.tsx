// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vite-plus/test";
import {
  mockupHomography,
  projectMockupPoint,
} from "@/modules/customization/native-mockup-perspective";
import { MaskControl } from "./MaskControl";
import { normalizeMask, updateMaskGeometry } from "./mask-geometry";
import type { BoundingRect, Point, Position } from "@pod/types/common";

const rect: BoundingRect = { left: 25, top: 30, width: 120, height: 90, angle: 0 };
const oversized = { left: 0, top: 0, width: 170, height: 128 };
it("preserves valid masks and recovers oversized geometry while clamping corner and center independently", () => {
  const small = { left: 4, top: 5, width: 12, height: 13 };
  expect(normalizeMask(small, rect)).toEqual(small);
  const clamped = normalizeMask(oversized, rect);
  expect(clamped).toEqual({ left: 0, top: 0, width: 120, height: 90 });
  const shrink = updateMaskGeometry(clamped, rect, { x: -25, y: -200 }, "br");
  expect(shrink).toEqual({ left: 0, top: 0, width: 95, height: 20 });
  expect(updateMaskGeometry(shrink, rect, { x: 500, y: 500 })).toEqual({
    left: 25,
    top: 70,
    width: 95,
    height: 20,
  });
});

it("uses real mouse handlers for oversized and warped masks, including rapid move events before a render", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const warped = { ...rect, angle: 17 };
  const perspective = {
    tl: { x: 4, y: 6 },
    tr: { x: 111, y: 8 },
    bl: { x: 15, y: 80 },
    br: { x: 102, y: 88 },
  };
  const zoom = 1.35;
  const changes: Position[] = [];
  function Harness({ transformed }: { transformed: boolean }) {
    const [position, setPosition] = useState(oversized);
    return (
      <div>
        <MaskControl
          position={position}
          containerRect={transformed ? warped : rect}
          perspective={transformed ? perspective : undefined}
          zoom={zoom}
          onChange={(next) => {
            changes.push(next);
            setPosition(next);
          }}
        />
      </div>
    );
  }
  function pointer(target: EventTarget, type: string, point: Point) {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, button: 0, clientX: point.x, clientY: point.y }),
    );
  }
  function screen(point: Point, transformed: boolean) {
    const r = transformed ? warped : rect;
    const projected = transformed
      ? projectMockupPoint(mockupHomography(r.width, r.height, perspective), point)
      : point;
    const rad = (r.angle * Math.PI) / 180;
    const x = projected.x - r.width / 2,
      y = projected.y - r.height / 2;
    return {
      x: (r.left + r.width / 2 + x * Math.cos(rad) - y * Math.sin(rad)) * zoom,
      y: (r.top + r.height / 2 + x * Math.sin(rad) + y * Math.cos(rad)) * zoom,
    };
  }
  try {
    for (const transformed of [false, true]) {
      await act(async () =>
        root.render(<Harness key={String(transformed)} transformed={transformed} />),
      );
      const handle = host.querySelector('[data-editor-mask-resize="br"]')!;
      expect(handle).toBeTruthy();
      await act(async () => {
        pointer(handle, "mousedown", screen({ x: 120, y: 90 }, transformed));
        pointer(document, "mousemove", screen({ x: 100, y: 65 }, transformed));
        pointer(document, "mousemove", screen({ x: 80, y: 50 }, transformed));
        pointer(document, "mouseup", screen({ x: 80, y: 50 }, transformed));
      });
      expect(changes.at(-1)?.width).toBeCloseTo(80, 0);
      expect(changes.at(-1)?.height).toBeCloseTo(50, 0);
      const mask = handle.parentElement!.parentElement!;
      await act(async () => {
        pointer(mask, "mousedown", screen({ x: 30, y: 25 }, transformed));
        pointer(document, "mousemove", screen({ x: 40, y: 35 }, transformed));
        pointer(document, "mouseup", screen({ x: 40, y: 35 }, transformed));
      });
      expect(changes.at(-1)?.left).toBeCloseTo(10, 0);
      expect(changes.at(-1)?.top).toBeCloseTo(10, 0);
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
