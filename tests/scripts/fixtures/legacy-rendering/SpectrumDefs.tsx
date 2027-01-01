import {
  spectrumColors,
  spectrumFrame,
  spectrumGlows,
  spectrumPeriod,
} from "@pod/layers/neon/spectrum";

/** The outline and its three halo scales use one repeated, local-space color
 * track. Export pins the gradient to the same authored phase as Canvas. */
export function SpectrumDefs({
  gradient,
  filter,
  width,
  height,
  strokeWidth = 1,
  zoom = 1,
  frozen = false,
}: {
  gradient: string;
  filter: string;
  width: number;
  height: number;
  strokeWidth?: number;
  zoom?: number;
  frozen?: boolean;
}) {
  const { start, period } = spectrumFrame(width, zoom, 0);
  // Match Canvas mask bleed; the old object-bounding-box filter could clip the
  // halo of short or very small text, especially in edge-aligned paragraphs.
  const pad = Math.ceil(
    strokeWidth / 2 + Math.max(...spectrumGlows.map((glow) => glow.radius * zoom)) * 3 + 2,
  );
  return (
    <>
      <linearGradient
        id={gradient}
        gradientUnits="userSpaceOnUse"
        x1={start}
        x2={start + period}
        y1={0}
        y2={0}
        spreadMethod="repeat"
      >
        {spectrumColors.map((color, i) => (
          <stop key={i} offset={i / (spectrumColors.length - 1)} stopColor={color} />
        ))}
        {!frozen && (
          <animateTransform
            attributeName="gradientTransform"
            type="translate"
            from="0 0"
            to={`${-period} 0`}
            dur={`${spectrumPeriod}ms`}
            repeatCount="indefinite"
          />
        )}
      </linearGradient>
      <filter
        id={filter}
        filterUnits="userSpaceOnUse"
        x={-pad}
        y={-pad}
        width={width + pad * 2}
        height={height + pad * 2}
        colorInterpolationFilters="sRGB"
      >
        {spectrumGlows.map(({ radius }, i) => (
          <feGaussianBlur
            key={i}
            in="SourceGraphic"
            stdDeviation={radius * zoom}
            result={`blur-${i}`}
          />
        ))}
        {spectrumGlows.map(({ opacity }, i) => (
          <feComponentTransfer key={i} in={`blur-${i}`} result={`glow-${i}`}>
            <feFuncA type="linear" slope={opacity} />
          </feComponentTransfer>
        ))}
        <feMerge>
          {spectrumGlows.map((_, i) => (
            <feMergeNode key={i} in={`glow-${i}`} />
          ))}
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </>
  );
}
