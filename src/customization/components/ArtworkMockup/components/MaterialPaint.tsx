import { lighting, type Lighting, type Material } from "@pod/utils/artwork/material";

export function paint(id: string, effect?: Material) {
  if (!effect) return {};
  return {
    fill:
      effect.finish === "gold" || effect.finish === "silver" ? `url(#metal-${id})` : effect.color,
    filter: `url(#relief-${id})`,
    opacity: (effect.intensity / 100) * (1 - effect.texture / 125),
  };
}

/** Work in local font units. Compensate for layer rotation so highlights share one light. */
export function MaterialPaint({
  id,
  effect,
  light,
  size,
  rotation = 0,
}: {
  id: string;
  effect?: Material;
  light?: Lighting;
  size: number;
  rotation?: number;
}) {
  if (!effect) return null;
  const source = lighting(effect.lighting ?? light);
  const degrees = source.angle - rotation;
  const radians = (degrees * Math.PI) / 180;
  const power = source.power / 100;
  const foil = effect.finish === "gold" || effect.finish === "silver";
  const laser = effect.finish === "laser";
  const raised = effect.finish === "emboss";
  const distance = ((size * effect.depth) / 100) * (foil ? 0.022 : laser ? 0.013 : 0.065);
  const dx = Math.cos(radians) * distance,
    dy = Math.sin(radians) * distance;
  const blur = Math.max(0.001, distance * (0.26 + effect.roughness / 100));
  const gloss = power * (1 - effect.roughness / 100);
  return (
    <>
      {foil && (
        <linearGradient
          id={"metal-" + id}
          x1="0%"
          y1="50%"
          x2="100%"
          y2="50%"
          gradientTransform={`rotate(${degrees + 22} .5 .5)`}
        >
          {[0, 0.17, 0.29, 0.47, 0.68, 0.76, 1].map((offset, i) => (
            <stop
              key={offset}
              offset={offset}
              stopColor={`color-mix(in srgb, ${effect.color}, ${i % 2 ? "white" : "black"} ${Math.round(gloss * [45, 52, 16, 100, 52, 73, 24][i])}%)`}
            />
          ))}
        </linearGradient>
      )}
      <filter
        id={"relief-" + id}
        x="-45%"
        y="-60%"
        width="190%"
        height="220%"
        colorInterpolationFilters="sRGB"
      >
        {laser ? (
          <>
            <feTurbulence
              baseFrequency={2 / Math.max(1, size * 0.08)}
              numOctaves="2"
              result="grain"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="grain"
              scale={distance * (1 + effect.roughness / 25)}
              xChannelSelector="R"
              yChannelSelector="G"
            />
            <feDropShadow
              dx={-dx}
              dy={-dy}
              stdDeviation={blur}
              floodColor={effect.color}
              floodOpacity={power}
            />
          </>
        ) : (
          <>
            <feGaussianBlur in="SourceAlpha" stdDeviation={blur} result="soft" />
            <feOffset in="soft" dx={raised ? dx : -dx} dy={raised ? dy : -dy} result="shift" />
            <feComposite in="SourceAlpha" in2="shift" operator="out" result="inside" />
            <feFlood floodColor="#160901" floodOpacity={power} />
            <feComposite in2="inside" operator="in" result="shade" />
            <feComposite in="shift" in2="SourceAlpha" operator="out" result="outside" />
            <feFlood floodColor="#fff3d9" floodOpacity={power} />
            <feComposite in2="outside" operator="in" result="lip" />
            <feMerge>
              <feMergeNode in="lip" />
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="shade" />
            </feMerge>
            {raised && <feDropShadow dx={-dx} dy={-dy} stdDeviation={blur} floodOpacity={power} />}
          </>
        )}
      </filter>
    </>
  );
}
