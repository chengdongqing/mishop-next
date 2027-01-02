export type Vec3 = readonly [number, number, number];
export type Triangle = {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  normal: Vec3;
  normals?: readonly Vec3[];
  part: number;
  material: number;
};
export type VehiclePaint = "copper" | "green" | "silver" | "blue";
export type VehicleSeat = "sand" | "black" | "red";
export type VehicleWheel = "sport" | "blade";
export type VehicleView = {
  yaw: number;
  pitch: number;
  paint: VehiclePaint;
  seat: VehicleSeat;
  wheel: VehicleWheel;
  leftDoor: number;
  rightDoor: number;
};
export const defaultVehicle: VehicleView = {
  yaw: -0.68,
  pitch: 0.31,
  paint: "copper",
  seat: "sand",
  wheel: "sport",
  leftDoor: 0,
  rightDoor: 0,
};
export const vehiclePaints: readonly VehiclePaint[] = ["copper", "green", "silver", "blue"];
export const vehicleSeats: readonly VehicleSeat[] = ["sand", "black", "red"];
export const vehicleWheels: readonly VehicleWheel[] = ["sport", "blade"];
const paintColors: Record<VehiclePaint, Vec3> = {
  copper: [0.72, 0.25, 0.09],
  green: [0.07, 0.29, 0.23],
  silver: [0.61, 0.67, 0.72],
  blue: [0.13, 0.29, 0.6],
};
const seatColors: Record<VehicleSeat, Vec3> = {
  sand: [0.62, 0.42, 0.25],
  black: [0.1, 0.11, 0.13],
  red: [0.52, 0.12, 0.1],
};
const staticColors: Record<number, Vec3> = {
  1: [0.12, 0.14, 0.16],
  2: [0.15, 0.3, 0.4],
  3: [0.055, 0.06, 0.065],
  4: [0.6, 0.65, 0.7],
  6: [0.18, 0.19, 0.2],
  7: [0.86, 0.94, 1],
  8: [0.8, 0.065, 0.09],
};
export function vehicleColor(view: VehicleView, material: number): Vec3 {
  return material === 0
    ? paintColors[view.paint]
    : material === 5
      ? seatColors[view.seat]
      : (staticColors[material] ?? staticColors[1]);
}
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (v: Vec3): Vec3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
export const vehicleDot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
type Section = { z: number; w: number; lo: number; hi: number };
export function buildVehicle(wheel: VehicleWheel): Triangle[] {
  const out: Triangle[] = [];
  const tri = (a: Vec3, b: Vec3, c: Vec3, material: number, part = 0) => {
    const n = cross(subtract(b, a), subtract(c, a));
    if (Math.hypot(...n) > 1e-7) out.push({ a, b, c, normal: norm(n), part, material });
  };
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, m: number, part = 0) => {
    tri(a, b, c, m, part);
    tri(a, c, d, m, part);
  };
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    m: number,
    part = 0,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      d = y + h / 2,
      e = z - l / 2,
      f = z + l / 2;
    quad([a, c, e], [b, c, e], [b, d, e], [a, d, e], m, part);
    quad([b, c, f], [a, c, f], [a, d, f], [b, d, f], m, part);
    quad([a, c, f], [a, c, e], [a, d, e], [a, d, f], m, part);
    quad([b, c, e], [b, c, f], [b, d, f], [b, d, e], m, part);
    quad([a, d, e], [b, d, e], [b, d, f], [a, d, f], m, part);
    quad([a, c, f], [b, c, f], [b, c, e], [a, c, e], m, part);
  }
  function hull(sections: Section[], m: number, part = 0, centerX = 0) {
    // Superellipse contours and intermediate longitudinal sections smooth the
    // shoulders without needing an external vehicle model.
    const steps = 16;
    const expanded = sections.flatMap((section, index) => {
      const next = sections[index + 1];
      if (!next) return [section];
      const middle = {
        z: (section.z + next.z) * 0.5,
        w: (section.w + next.w) * 0.5,
        lo: (section.lo + next.lo) * 0.5,
        hi: (section.hi + next.hi) * 0.5,
      };
      return [section, middle];
    });
    const rows = expanded.map(({ z, w, lo, hi }) =>
      Array.from({ length: steps }, (_, i): Vec3 => {
        const a = (i * Math.PI * 2) / steps,
          c = Math.cos(a),
          s = Math.sin(a);
        return [
          centerX + w * Math.sign(c) * Math.pow(Math.abs(c), 0.46),
          (lo + hi) * 0.5 + (hi - lo) * 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.46),
          z,
        ];
      }),
    );
    const first = out.length;
    rows
      .slice(1)
      .forEach((r, k) =>
        r.forEach((v, i) =>
          quad(rows[k][i], rows[k][(i + 1) % steps], r[(i + 1) % steps], v, m, part),
        ),
      );
    const smoothFaces = out.slice(first);
    const sums = new Map<Vec3, Vec3>();
    for (const face of smoothFaces)
      for (const point of [face.a, face.b, face.c]) {
        const old = sums.get(point) ?? [0, 0, 0];
        sums.set(point, [
          old[0] + face.normal[0],
          old[1] + face.normal[1],
          old[2] + face.normal[2],
        ]);
      }
    for (const face of smoothFaces)
      face.normals = [face.a, face.b, face.c].map((point) => norm(sums.get(point)!));
    // End caps remain planar for crisp bumper and upholstery seams.
    for (const r of [rows[0], rows[rows.length - 1]])
      for (let i = 1; i < steps - 1; i++) tri(r[0], r[i], r[i + 1], m, part);
  }
  // Original compact open-top concept. Continuous chassis, hood and rear deck.
  hull(
    [
      { z: -2.06, w: 0.66, lo: 0.24, hi: 0.62 },
      { z: -1.82, w: 0.89, lo: 0.22, hi: 0.68 },
      { z: -1.14, w: 0.94, lo: 0.2, hi: 0.69 },
      { z: 0.95, w: 0.93, lo: 0.2, hi: 0.65 },
      { z: 1.77, w: 0.86, lo: 0.23, hi: 0.64 },
      { z: 2.08, w: 0.59, lo: 0.25, hi: 0.57 },
    ],
    0,
  );
  hull(
    [
      { z: 0.52, w: 0.78, lo: 0.57, hi: 0.88 },
      { z: 0.95, w: 0.87, lo: 0.57, hi: 0.85 },
      { z: 1.67, w: 0.84, lo: 0.55, hi: 0.75 },
      { z: 2.04, w: 0.61, lo: 0.5, hi: 0.61 },
    ],
    0,
  );
  hull(
    [
      { z: -2.04, w: 0.61, lo: 0.57, hi: 0.71 },
      { z: -1.73, w: 0.86, lo: 0.58, hi: 0.84 },
      { z: -1.03, w: 0.9, lo: 0.58, hi: 0.91 },
      { z: -0.67, w: 0.81, lo: 0.59, hi: 0.83 },
    ],
    0,
  );
  // Flat cockpit floor, dashboard and roll hoops.
  box(0, 0.65, -0.04, 1.4, 0.12, 1.34, 6);
  box(0, 0.86, 0.54, 1.34, 0.2, 0.18, 1);
  for (const side of [-1, 1]) {
    const part = side < 0 ? 1 : 2;
    box(side * 0.86, 0.7, -0.09, 0.1, 0.35, 1.13, 0, part);
    box(side * 0.921, 0.85, 0.23, 0.028, 0.036, 0.18, 4, part);
    hull(
      [
        { z: -0.37, w: 0.17, lo: 0.7, hi: 0.79 },
        { z: -0.23, w: 0.23, lo: 0.65, hi: 0.83 },
        { z: 0.09, w: 0.21, lo: 0.66, hi: 0.81 },
        { z: 0.15, w: 0.17, lo: 0.7, hi: 0.78 },
      ],
      5,
      0,
      side * 0.38,
    );
    hull(
      [
        { z: -0.44, w: 0.18, lo: 0.77, hi: 1.1 },
        { z: -0.38, w: 0.225, lo: 0.72, hi: 1.14 },
        { z: -0.3, w: 0.19, lo: 0.76, hi: 1.11 },
      ],
      5,
      0,
      side * 0.38,
    );
    hull(
      [
        { z: -0.45, w: 0.1, lo: 1.07, hi: 1.25 },
        { z: -0.37, w: 0.125, lo: 1.05, hi: 1.26 },
        { z: -0.3, w: 0.1, lo: 1.08, hi: 1.22 },
      ],
      5,
      0,
      side * 0.38,
    );
    box(side * 0.91, 0.92, 0.38, 0.19, 0.075, 0.13, 0, part);
    box(side * 0.98, 0.923, 0.317, 0.09, 0.052, 0.015, 4, part);
    box(side * 0.43, 0.565, 2.085, 0.29, 0.035, 0.035, 7);
    box(side * 0.43, 0.68, -2.055, 0.3, 0.05, 0.04, 8);
  }
  // Low sloped windscreen, with dark trim along its top.
  quad([-0.73, 0.85, 0.64], [0.73, 0.85, 0.64], [0.6, 1.24, 0.38], [-0.6, 1.24, 0.38], 2);
  box(0, 1.245, 0.38, 1.22, 0.035, 0.04, 1);
  // Thin lower diffuser, splitter and grille.
  box(0, 0.28, 2.055, 1.27, 0.085, 0.12, 1);
  box(0, 0.26, -2.04, 1.33, 0.09, 0.12, 1);
  box(0, 0.44, 2.075, 0.85, 0.12, 0.035, 1);
  // Four tires, with a recessed rim and either 5 or 10 actual spokes.
  for (const side of [-1, 1])
    for (const axle of [-1.35, 1.37]) {
      const cy = 0.36,
        cx = side * 1.055,
        innerX = side * 0.78,
        outerR = 0.365,
        innerR = 0.258;
      const point = (x: number, r: number, a: number): Vec3 => [
        x,
        cy + Math.cos(a) * r,
        axle + Math.sin(a) * r,
      ];
      const recessed = cx - side * 0.034;
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16,
          b = ((i + 1) * Math.PI) / 16;
        quad(
          point(innerX, outerR, a),
          point(cx, outerR, a),
          point(cx, outerR, b),
          point(innerX, outerR, b),
          3,
        );
        quad(
          point(cx, outerR, a),
          point(cx, innerR, a),
          point(cx, innerR, b),
          point(cx, outerR, b),
          3,
        );
        quad(
          point(cx, innerR, a),
          point(cx, 0.231, a),
          point(cx, 0.231, b),
          point(cx, innerR, b),
          4,
        );
        tri([recessed, cy, axle], point(recessed, 0.232, a), point(recessed, 0.232, b), 1);
        tri([cx, cy, axle], point(cx, 0.068, a), point(cx, 0.068, b), 4);
      }
      const count = wheel === "sport" ? 5 : 10;
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count,
          delta = wheel === "sport" ? 0.035 : 0.022,
          twist = wheel === "blade" ? 0.24 : 0;
        quad(
          point(cx, 0.06, a - delta * 4),
          point(cx, 0.236, a + twist - delta),
          point(cx, 0.236, a + twist + delta),
          point(cx, 0.06, a + delta * 4),
          4,
        );
      }
    }
  return out;
}

/** Both renderers use the same door hinge and orbit equations. */
function turnY(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
export function doorTransform(v: Vec3, part: number, view: VehicleView, normal = false): Vec3 {
  if (!part) return v;
  const side = part === 1 ? -1 : 1,
    open = part === 1 ? view.leftDoor : view.rightDoor;
  const angle = -side * open * 1.04;
  const hinge: Vec3 = [side * 0.86, 0, 0.475];
  if (normal) return turnY(v, angle);
  const p = turnY(subtract(v, hinge), angle);
  return [p[0] + hinge[0], p[1], p[2] + hinge[2]];
}
export function cameraTransform(v: Vec3, view: VehicleView, normal = false): Vec3 {
  const p = turnY(normal ? v : [v[0], v[1] - 0.7, v[2]], view.yaw);
  const c = Math.cos(view.pitch),
    s = Math.sin(view.pitch);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}
export function projectVehicle(v: Vec3, width: number, height: number): Vec3 {
  const aspect = width / height,
    scale = Math.min(0.43, aspect * 0.36),
    w = 1 - v[2] / 11;
  return [
    (0.5 + (v[0] * scale) / (2 * aspect * w)) * width,
    (0.5 - (v[1] * scale) / (2 * w)) * height,
    v[2],
  ];
}
export function vehicleUniforms(view: VehicleView, width: number, height: number) {
  return new Float32Array([
    Math.max(1, width),
    Math.max(1, height),
    view.yaw,
    view.pitch,
    ...paintColors[view.paint],
    view.leftDoor,
    ...seatColors[view.seat],
    view.rightDoor,
  ]);
}
export function vehicleVertexData(triangles: readonly Triangle[]) {
  const values: number[] = [];
  for (const t of triangles)
    [t.a, t.b, t.c].forEach((v, index) =>
      values.push(...v, t.part, ...(t.normals?.[index] ?? t.normal), t.material),
    );
  return new Float32Array(values);
}
export type VehicleRenderer = { draw(view: VehicleView): void; dispose(): void };
