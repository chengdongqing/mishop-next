import { projector, outline, type Part, type Pose } from "./scene";
export function createProjection(canvas: HTMLCanvasElement, parts: Part[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  const shapes = parts.map((part) => ({ part, ring: outline(part, part.w > 0.6 ? 11 : 3) }));
  return {
    draw(view: Pose) {
      const { width, height } = canvas;
      const projectPoint = projector(view, width, height);
      ctx.clearRect(0, 0, width, height);
      for (const { part, ring } of shapes) {
        const { x, y, layer, z, thickness, color, finish, w } = part;
        function project(u: number, v: number, h: number) {
          return projectPoint(u, v, h, layer);
        }
        const top = z + thickness;
        const face = new Path2D();
        const side = new Path2D();
        ring.forEach(([u, v], i) => {
          const [x1, y1] = ring[(i + 1) % ring.length];
          const p = project(u, v, top),
            q = project(x1, y1, top);
          face.lineTo(...p);
          if (p[0] > q[0]) {
            side.moveTo(...p);
            side.lineTo(...q);
            side.lineTo(...project(x1, y1, z));
            side.lineTo(...project(u, v, z));
            side.closePath();
          }
        });
        face.closePath();
        ctx.fillStyle = color;
        ctx.fill(side);
        ctx.fillStyle = "#08122366";
        ctx.fill(side);
        const gradient = ctx.createLinearGradient(
          ...project(x - w / 2, y, top),
          ...project(x + w / 2, y, top),
        );
        gradient.addColorStop(0, "#00152b33");
        gradient.addColorStop(0.33, finish === 3 ? "#769efa99" : "#ffffff30");
        gradient.addColorStop(0.67, "#00091a30");
        gradient.addColorStop(1, "#d4edff20");
        ctx.fillStyle = color;
        ctx.fill(face);
        ctx.fillStyle = gradient;
        ctx.fill(face);
        if (w > 0.5) {
          ctx.strokeStyle = "#ffffff55";
          ctx.lineWidth = 0.9;
          ctx.stroke(face);
        }
      }
    },
  };
}
