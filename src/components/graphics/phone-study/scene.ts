// Local coordinates run along the handset, across it and out of its back.
export type Part = {
  layer: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  r: number;
  thickness: number;
  color: string;
  finish: number;
};
export function handset() {
  const parts: Part[] = [];
  let layer = 0;
  function plate(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    r: number,
    thickness: number,
    color: string,
    finish = 1,
  ) {
    parts.push({ layer, x, y, z, w, h, r, thickness, color, finish });
  }
  function disc(x: number, y: number, z: number, r: number, t: number, color: string, finish = 1) {
    plate(x, y, z, r * 2, r * 2, r, t, color, finish);
  }
  const edge = "#a8b2bb",
    silver = "#d5dce2",
    ink = "#141920",
    coal = "#272e36",
    gold = "#d89c59";
  // Display backplane and gasket
  plate(0, 0, 0, 5.6, 2.65, 0.39, 0.062, ink, 2);
  plate(0, 0, 0.062, 5.49, 2.54, 0.34, 0.012, "#414a56");
  plate(0.24, 0, 0.074, 4.82, 2.34, 0.24, 0.005, "#242b36");
  for (let j = 0; j < 12; j++)
    plate(-2.29, -0.52 + j * 0.093, 0.075, 0.32, 0.048, 0.015, 0.006, gold);
  layer++;
  plate(0, 0, 0.08, 5.62, 2.67, 0.4, 0.166, edge);
  plate(0, 0, 0.246, 5.52, 2.56, 0.35, 0.008, ink);
  plate(0, 0, 0.254, 5.38, 2.46, 0.31, 0.006, "#616871");
  for (const x of [-2.13, 2.13])
    for (const y of [-1.33, 1.33]) plate(x, y, 0.082, 0.034, 0.015, 0.004, 0.16, "#45484b");
  for (const [x, w] of [
    [-1.12, 0.84],
    [-0.17, 0.44],
  ])
    plate(x, 1.349, 0.112, w, 0.067, 0.03, 0.084, silver);
  for (const x of [-2.42, 2.42])
    for (const y of [-0.97, 0.97]) {
      disc(x, y, 0.26, 0.066, 0.014, ink);
      disc(x, y, 0.274, 0.044, 0.01, silver);
      plate(x, y, 0.284, 0.055, 0.012, 0.003, 0.003, coal);
    }
  layer++;
  plate(-1.64, 0, 0.286, 1.98, 2.29, 0.2, 0.035, "#1b4844", 0);
  plate(0.82, 0, 0.286, 2.83, 2.28, 0.13, 0.05, coal, 0);
  plate(0.82, 0, 0.336, 2.73, 2.16, 0.09, 0.008, "#424851", 0);
  plate(2.45, 0, 0.286, 0.32, 2.1, 0.1, 0.034, "#193635");
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const x = -2.29 + 0.62 * i,
        y = -0.74 + 0.74 * j;
      plate(x, y, 0.321, 0.49, 0.54, 0.04, 0.031, edge);
      plate(x, y, 0.352, 0.42, 0.47, 0.03, 0.01, (i + j) % 2 ? ink : "#555e66");
      for (let pin = 0; pin < 6; pin++)
        plate(x - 0.18 + 0.071 * pin, y + 0.3, 0.325, 0.032, 0.06, 0.006, 0.012, gold);
    }
  for (let j = 0; j < 9; j++)
    plate(2.45, -0.84 + j * 0.21, 0.32, 0.21, 0.12, 0.02, 0.017, j % 2 ? gold : edge);
  layer++;
  plate(-0.25, 0, 0.367, 4.62, 2.27, 0.21, 0.025, ink, 0);
  for (const y of [-0.54, 0.54]) plate(1.91, y, 0.395, 1.25, 0.17, 0.025, 0.008, gold);
  disc(0.33, 0, 0.392, 1.045, 0.022, coal);
  for (let i = 0; i < 13; i++) {
    const r = 0.96 - i * 0.038;
    disc(0.33, 0, 0.414 + i * 0.002, r, 0.001, i % 2 ? "#bb6333" : "#e29955");
    disc(0.33, 0, 0.415 + i * 0.002, r - 0.029, 0.001, "#4f3028");
  }
  disc(0.33, 0, 0.44, 0.47, 0.005, ink);
  layer++;
  plate(0, 0, 0.449, 5.57, 2.62, 0.38, 0.056, silver);
  plate(0, 0, 0.505, 5.49, 2.54, 0.35, 0.016, "#b5c5cd", 0);
  const cx = -1.39;
  disc(cx, 0, 0.522, 1.148, 0.068, "#525961");
  disc(cx, 0, 0.59, 1.13, 0.034, silver);
  disc(cx, 0, 0.624, 1.095, 0.018, ink, 2);
  disc(cx, 0, 0.642, 1.042, 0.008, "#20262d", 2);
  for (const [x, y] of [
    [-0.43, -0.42],
    [0.43, -0.42],
    [-0.43, 0.42],
    [0.43, 0.42],
  ]) {
    disc(cx + x, y, 0.65, 0.376, 0.022, "#555c67");
    disc(cx + x, y, 0.672, 0.35, 0.014, "#090b14", 2);
    disc(cx + x, y, 0.686, 0.277, 0.006, "#303b5a", 2);
    disc(cx + x, y, 0.692, 0.246, 0.004, "#071224", 3);
    disc(cx + x - 0.082, y - 0.09, 0.696, 0.038, 0.002, "#9ec7fe", 2);
  }
  disc(cx + 0.91, 0, 0.651, 0.072, 0.006, "#fff1ce", 0);
  return parts;
}

const clamp = (p: number) => Math.min(1, Math.max(0, p));
function ease(p: number) {
  const u = clamp(p);
  return u * u * (3 - 2 * u);
}
export function scrollPosition(top: number, offset: number, travel: number) {
  return travel > 0 ? clamp((offset - top) / travel) : 0;
}
export function pose(progress: number) {
  const p = clamp(progress);
  const opening = ease((p - 0.025) / 0.39),
    closing = ease((p - 0.71) / 0.265);
  const spread = opening - closing;
  // Animate gaps, not absolute positions. Staggered layers can never cross.
  const gaps = Array.from(
    { length: 4 },
    (_, i) =>
      1.26 * (ease((p - 0.025 - (3 - i) * 0.033) / 0.29) - ease((p - 0.71 - i * 0.018) / 0.21)),
  );
  const lifts = [-gaps[0] - gaps[1], -gaps[1], 0, gaps[2], gaps[2] + gaps[3]];
  const tilt = 0.61 + 0.46 * spread;
  const spin = -0.42 + 0.59 * ease(p) - 0.16 * closing;
  const stops = [0.09, 0.255, 0.405, 0.55, 0.695, 0.89];
  const stage = stops.filter((t) => p >= t).length;
  const focus =
    stage > 0 && stage < 6
      ? ease((p - stops[stage - 1]) / 0.032) * ease((stops[stage] - p) / 0.032)
      : 0;
  return {
    lifts,
    tilt,
    spin,
    spread,
    stage,
    focus,
  };
}

// Rounded convex profile shared by the GPU mesh and the 2D projection.
export function outline(part: Part, steps: number) {
  const { x, y, w, h, r } = part;
  const points = [];
  for (let corner = 0; corner < 4; corner++) {
    const dx = corner === 0 || corner === 3 ? 1 : -1,
      dy = corner < 2 ? 1 : -1;
    for (let i = 0; i <= steps; i++) {
      const a = ((corner + i / steps) * Math.PI) / 2;
      points.push([x + dx * (w / 2 - r) + r * Math.cos(a), y + dy * (h / 2 - r) + r * Math.sin(a)]);
    }
  }
  return points;
}
export type Pose = ReturnType<typeof pose>;
export function camera(view: Pose, width: number, height: number) {
  const { tilt, spin, spread } = view;
  const scale = Math.min(width / (7.25 - 0.5 * spread), height / (4.65 + 2.72 * spread));
  return [
    Math.cos(spin),
    Math.sin(spin),
    Math.cos(tilt),
    Math.sin(tilt),
    scale / width,
    scale / height,
    ...view.lifts,
    0,
  ];
}

export function projector(view: Pose, width: number, height: number) {
  const [c, s, a, b, scale] = camera(view, width, height);
  return (u: number, v: number, h: number, layer: number) => {
    const across = u * s + v * c,
      up = h - 0.34 + view.lifts[layer];
    const k = (width * scale) / (1 - (across * b + up * a) / 16);
    return [width / 2 + (u * c - v * s) * k, height / 2 + (across * a - up * b) * k] as const;
  };
}
// Points on the camera surround, winding, board, frame and contact rail.
const pins = [
  [-1.39, 0.02, 0.66],
  [0.32, 0.72, 0.45],
  [-1.66, 0.73, 0.37],
  [-2.41, 0.97, 0.29],
  [-2.28, 0.21, 0.08],
];
export function focusPoint(view: Pose, width: number, height: number) {
  const pin = pins[view.stage - 1];
  return pin ? projector(view, width, height)(pin[0], pin[1], pin[2], 5 - view.stage) : null;
}
