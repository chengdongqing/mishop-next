import {
  buildVehicle,
  cameraTransform,
  doorTransform,
  projectVehicle,
  vehicleColor,
  vehicleDot,
  type Triangle,
  type VehicleRenderer,
  type VehicleWheel,
} from "./scene";
export function createVehicleFallback(canvas: HTMLCanvasElement): VehicleRenderer | undefined {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let wheel: VehicleWheel | undefined,
    mesh: Triangle[] = [];
  return {
    dispose() {
      mesh = [];
    },
    draw(view) {
      if (wheel !== view.wheel) {
        wheel = view.wheel;
        mesh = buildVehicle(wheel);
      }
      const w = canvas.width,
        h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const faces = mesh
        .map((t) => {
          const points = [t.a, t.b, t.c].map((v) =>
            projectVehicle(cameraTransform(doorTransform(v, t.part, view), view), w, h),
          );
          let n = cameraTransform(doorTransform(t.normal, t.part, view, true), view, true);
          if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
          const diffuse = 0.42 + 0.63 * Math.max(0, vehicleDot(n, [-0.48, 0.57, 0.67]));
          const spec =
            Math.pow(Math.max(0, vehicleDot(n, [-0.26, 0.34, 0.9])), 24) *
            (t.material === 0 || t.material === 4 ? 0.58 : 0.12);
          const rgb = vehicleColor(view, t.material).map((c) =>
            Math.round(Math.min(1, c * diffuse + spec) * 255),
          );
          return {
            points,
            depth: (points[0][2] + points[1][2] + points[2][2]) / 3,
            color: `rgb(${rgb.join(",")})`,
          };
        })
        .sort((a, b) => a.depth - b.depth);
      for (const f of faces) {
        ctx.beginPath();
        ctx.moveTo(f.points[0][0], f.points[0][1]);
        ctx.lineTo(f.points[1][0], f.points[1][1]);
        ctx.lineTo(f.points[2][0], f.points[2][1]);
        ctx.closePath();
        ctx.fillStyle = f.color;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 0.55;
        ctx.fill();
        ctx.stroke();
      }
    },
  };
}
