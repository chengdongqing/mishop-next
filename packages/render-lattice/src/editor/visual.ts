export const controlTokens = {
  border: 2,
  dash: 1,
  corner: 7,
  rotation: 9,
  offset: 19,
  icon: 12,
  hitPadding: 3,
  font: "400 12px Arial, sans-serif",
  shadow: "rgba(0,0,0,.24)",
  blur: 6,
  drop: 2,
  ring: 1,
} as const;
export function controlVisual(
  box: { width: number; height: number; rotation: number },
  zoom: number,
) {
  const w = (box.width * zoom) / 2,
    h = (box.height * zoom) / 2,
    t = controlTokens;
  const size = Math.round(box.width) + " × " + Math.round(box.height);
  const angle = Math.round(box.rotation) + "°";
  const labels = [
    {
      kind: "angle",
      text: angle,
      x: 37,
      y: -h + 1,
      width: 46,
      height: 22,
      bg: "--editor-angle-surface",
      ink: "--editor-angle-text",
      background: "rgba(0,0,0,.6)",
      color: "#fff",
    },
    {
      kind: "size",
      text: size,
      x: 0,
      y: h + 11,
      width: Math.ceil((size.length - 3) * 6.68 + 28),
      height: 20,
      bg: "--editor-size-surface",
      ink: "--editor-size-text",
      background: "white",
      color: "#103438",
    },
  ];
  const knobs = [
    { name: "ne", x: w, y: -h, r: t.corner },
    { name: "se", x: w, y: h, r: t.corner },
    { name: "sw", x: -w, y: h, r: t.corner },
    { name: "nw", x: -w, y: -h, r: t.corner },
    { name: "rotate", x: 0, y: -h - t.offset, r: t.rotation },
  ];
  return {
    w,
    h,
    labels,
    knobs,
    stem: {
      x: -t.border / 2,
      y: -h - t.offset + t.rotation,
      width: t.border,
      height: t.offset - t.rotation + t.border,
    },
    axes: `M${-w + t.border} 0H${w - t.border}M0 ${-h + t.border}V${h - t.border}`,
  };
}
