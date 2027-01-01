import {
  mockupHomography,
  projectMockupPoint,
} from "@/modules/customization/native-mockup-perspective";
import type { BoundingRect, Point, Position } from "@pod/types/common";
import type { IPerspectiveTransform } from "@pod/types/campaign";

export const modelCorners = (rect: Position): Point[] => [
  { x: rect.left + rect.width, y: rect.top },
  { x: rect.left + rect.width, y: rect.top + rect.height },
  { x: rect.left, y: rect.top + rect.height },
  { x: rect.left, y: rect.top },
];
export type ProjectionControl =
  | {
      mode: "mask";
      rect: BoundingRect;
      mask: Position;
      perspective?: IPerspectiveTransform;
      onStart(): void;
      onEnd(): void;
      onChange(mask: Position): void;
    }
  | {
      mode: "perspective";
      rect: BoundingRect;
      perspective: IPerspectiveTransform;
      onStart(): void;
      onEnd(): void;
      onChange(p: IPerspectiveTransform): void;
    };
/** Forward project layer-local points in the same order as model rendering,
 * mask hit testing and the existing SVG perspective geometry. */
export function modelProject(rect: BoundingRect, perspective?: IPerspectiveTransform) {
  const cx = rect.width / 2,
    cy = rect.height / 2,
    angle = (rect.angle * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  let matrix: ReturnType<typeof mockupHomography> | undefined;
  if (perspective)
    try {
      matrix = mockupHomography(rect.width, rect.height, perspective);
    } catch {
      /* invalid transient quad */
    }
  return (p: Point): Point => {
    let q = p;
    if (matrix)
      try {
        q = projectMockupPoint(matrix, p);
      } catch {
        /* retain local point outside horizon */
      }
    const x = q.x - cx,
      y = q.y - cy;
    return { x: rect.left + cx + x * cos - y * sin, y: rect.top + cy + x * sin + y * cos };
  };
}
export function modelPolygon(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}
export function drawProjectionControl(
  ctx: CanvasRenderingContext2D,
  zoom: number,
  control: ProjectionControl,
) {
  const theme = getComputedStyle(ctx.canvas),
    selection = theme.getPropertyValue("--editor-selection").trim() || "#00c4cc";
  const handleColor = theme.getPropertyValue("--editor-handle-surface").trim() || "#fff";
  const project = modelProject(
    control.rect,
    control.mode === "mask" ? control.perspective : undefined,
  );
  const handle = (p: Point) => {
    const points = Array.from({ length: 24 }, (_, i) => {
      const angle = (i * Math.PI) / 12;
      return project({
        x: p.x + (Math.cos(angle) * 7) / zoom,
        y: p.y + (Math.sin(angle) * 7) / zoom,
      });
    });
    ctx.save();
    ctx.shadowColor = "rgba(57,76,96,.15)";
    ctx.shadowBlur = 5;
    ctx.fillStyle = handleColor;
    modelPolygon(ctx, points);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(53,71,90,.2)";
    ctx.lineWidth = 1 / zoom;
    ctx.stroke();
    ctx.restore();
  };
  if (control.mode === "mask") {
    modelPolygon(
      ctx,
      modelCorners({ left: 0, top: 0, width: control.rect.width, height: control.rect.height }).map(
        project,
      ),
    );
    ctx.lineWidth = 1 / zoom;
    ctx.strokeStyle = selection;
    ctx.stroke();
    modelPolygon(ctx, modelCorners(control.mask).map(project));
    ctx.lineWidth = 2 / zoom;
    ctx.strokeStyle = "#4cc249";
    ctx.stroke();
    for (const p of modelCorners(control.mask)) handle(p);
  } else for (const key of ["tr", "br", "bl", "tl"] as const) handle(control.perspective[key]);
}
