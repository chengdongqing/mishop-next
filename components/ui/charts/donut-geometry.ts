const CENTER = 50;
const OUTER_RADIUS = 47;
const INNER_RADIUS = 33;

function polar(radius: number, turn: number) {
  const angle = (turn % 1) * 2 * Math.PI;
  const round = (coordinate: number) => Math.round(coordinate * 1e10) / 1e10;
  return [round(CENTER + radius * Math.cos(angle)), round(CENTER + radius * Math.sin(angle))].join(
    " ",
  );
}

/** Exact annular sectors share radial boundaries. A closed-circle dashed
 * stroke can wrap at its seam and produce a small triangular overlap
 * between the final and first colors in Chromium. Zero-length arcs are
 * not drawn, and a full ring uses an undashed circle. */
export function donutGeometry(values: readonly number[]) {
  const positive = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const total = positive.reduce((sum, value) => sum + value, 0);
  let cumulative = 0;
  const segments = positive.map((value) => {
    if (!value || !Number.isFinite(total) || total <= 0) return null;
    const start = cumulative / total;
    cumulative += value;
    const end = cumulative / total;
    const span = end - start;
    if (span <= 0) return null;
    if (start === 0 && end === 1) return { kind: "full" as const };
    const large = span > 0.5 ? 1 : 0;
    return {
      kind: "sector" as const,
      path: `M ${polar(OUTER_RADIUS, start)} A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${large} 1 ${polar(OUTER_RADIUS, end)} L ${polar(INNER_RADIUS, end)} A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${large} 0 ${polar(INNER_RADIUS, start)} Z`,
    };
  });
  return { total, segments };
}
