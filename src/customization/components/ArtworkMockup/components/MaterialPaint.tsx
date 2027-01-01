import { Fragment } from "react";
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

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const color = (components: number[]) =>
  "#" +
  components
    .map((c) =>
      Math.round(clamp(c) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

/** Independent native SVG material. Blur alpha to obtain a continuous relief
 * surface and illuminate its normals with SVG lighting primitives. The same
 * material parameters and light geometry drive the native Canvas equivalent,
 * but this path never invokes Canvas, WebGL or a rasterized SVG image. */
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
  const elevation = (source.elevation * Math.PI) / 180;
  const horizontal = source.elevation === 90 ? 0 : Math.cos(elevation);
  const vertical = Math.sin(elevation);
  const power = source.power / 100;
  const depth = effect.depth / 100;
  const roughness = effect.roughness / 100;
  const texture = effect.texture / 100;
  const foil = effect.finish === "gold" || effect.finish === "silver";
  const laser = effect.finish === "laser";
  const raised = effect.finish === "emboss";
  const direction = foil || raised ? 1 : -1;
  const radius = Math.max(0, size * depth * (foil ? 0.022 : laser ? 0.013 : 0.065));
  const relief = radius * Math.min(1.414, horizontal * 1.414);
  const dx = Math.cos(radians) * horizontal * relief * direction;
  const dy = Math.sin(radians) * horizontal * relief * direction;
  // Two opposed slopes become positive/negative normals respectively.
  const blur = Math.max(0.65, radius * (0.22 + roughness * 0.6));
  const surfaceScale = direction * depth * blur * (foil || (raised && roughness < 0.1) ? 3 : 5);
  const diffuseSlope = power * 1.6 * (foil ? 0.7 : laser ? 0.48 : 0.85);
  const highlightSlope = power * 1.6 * (foil ? 0.42 : laser ? 0.12 : 0.56);
  const exactRelief = !foil && !laser && blur >= 1.25 && roughness >= 0.1;
  const worldAngle = (source.angle * Math.PI) / 180;
  const worldLx = Math.cos(worldAngle) * horizontal,
    worldLy = Math.sin(worldAngle) * horizontal;
  const reflectionAngle =
    horizontal < 0.0001
      ? (Math.atan2(worldLy, worldLx + 0.00001) * 180) / Math.PI - rotation
      : degrees;
  const colors = rgb(effect.color);
  const phase = -size * vertical * 0.55;
  const reflectionPeriod = Math.max(0.01, (size * 2 * Math.PI) / 10);
  const metallicColor = (offset: number) => {
    const bands = Math.pow(0.5 + 0.5 * Math.cos(offset * 2 * Math.PI), mix(4, 1, roughness));
    const reflection = clamp(power * bands * 0.56 * (1 - roughness * 0.65), 0, 0.88);
    return color(
      colors.map((c, i) =>
        mix(mix(c, c * mix(0.62, 1, 0.45 + 0.55 * bands), power), [1, 0.98, 0.94][i], reflection),
      ),
    );
  };
  // Fractal noise is native SVG. A weak substrate grain modulates brightness;
  // laser uses stronger grain and coverage variations to look burned, not foil.
  const grainAmplitude = texture * (laser ? 0.65 : 0.23);
  const grainSlope = laser ? 0.23 + grainAmplitude : grainAmplitude;
  const grainIntercept = laser ? 0.78 - grainAmplitude / 2 : 1 - grainAmplitude / 2;
  const lipOpacity = power * depth * (foil ? 0.45 : 0.64);
  const shadowOpacity = power * depth * 0.55;
  return (
    <>
      {foil && (
        <linearGradient
          id={"metal-" + id}
          gradientUnits="userSpaceOnUse"
          x1={phase}
          y1="0"
          x2={phase + reflectionPeriod}
          y2="0"
          spreadMethod="repeat"
          gradientTransform={`rotate(${Number(reflectionAngle.toFixed(4))})`}
        >
          {Array.from({ length: 17 }, (_, i) => i / 16).map((offset) => (
            <stop key={offset} offset={offset} stopColor={metallicColor(offset)} />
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
        {/* Construct the same weighted alpha height field as the pixel shader:
            center 4/8, diagonals 1/8 each. Native SVG offsets avoid blurring
            fine serif edges into a continuous soft halo. */}
        {foil || (raised && roughness < 0.1) ? (
          <feGaussianBlur in="SourceAlpha" stdDeviation={blur} result="heightField" />
        ) : (
          <>
            {" "}
            <feComposite
              in="SourceAlpha"
              in2="SourceAlpha"
              operator="arithmetic"
              k2="0.5"
              result="height0"
            />
            {[
              [blur, blur],
              [-blur, -blur],
              [blur, -blur],
              [-blur, blur],
            ].map(([x, y], i) => (
              <Fragment key={i}>
                <feOffset in="SourceAlpha" dx={x} dy={y} result={"alphaSample" + i} />
                <feComposite
                  in={"height" + i}
                  in2={"alphaSample" + i}
                  operator="arithmetic"
                  k2="1"
                  k3="0.125"
                  result={i === 3 ? "heightField" : "height" + (i + 1)}
                />
              </Fragment>
            ))}
          </>
        )}
        {exactRelief ? (
          <PreciseRelief
            blur={blur}
            depth={depth}
            direction={direction}
            lightX={Math.cos(radians) * horizontal}
            lightY={Math.sin(radians) * horizontal}
            vertical={vertical}
            power={power}
          />
        ) : (
          <>
            <feDiffuseLighting
              in="heightField"
              result="diffuse"
              lightingColor="#ffffff"
              surfaceScale={surfaceScale}
              kernelUnitLength={blur}
              diffuseConstant="1"
            >
              <feDistantLight azimuth={degrees} elevation={source.elevation} />
            </feDiffuseLighting>
            {/* Flat normal brightness is sin(elevation). Subtract that baseline
            so a change in light height shades relief, not the entire glyph. */}
            <feDiffuseLighting
              in="heightField"
              result="backDiffuse"
              lightingColor="#ffffff"
              surfaceScale={surfaceScale}
              kernelUnitLength={blur}
              diffuseConstant="1"
            >
              <feDistantLight azimuth={degrees + 180} elevation={-source.elevation} />
            </feDiffuseLighting>
            <feComponentTransfer in="diffuse" result="shadeFactor">
              <feFuncR type="linear" slope={diffuseSlope} intercept={1 - vertical * diffuseSlope} />
              <feFuncG type="linear" slope={diffuseSlope} intercept={1 - vertical * diffuseSlope} />
              <feFuncB type="linear" slope={diffuseSlope} intercept={1 - vertical * diffuseSlope} />
            </feComponentTransfer>
            <feComponentTransfer in="backDiffuse" result="backShade">
              <feFuncR type="linear" slope={-diffuseSlope} intercept="1" />
              <feFuncG type="linear" slope={-diffuseSlope} intercept="1" />
              <feFuncB type="linear" slope={-diffuseSlope} intercept="1" />
            </feComponentTransfer>
            <feComposite
              in="shadeFactor"
              in2="backShade"
              operator="arithmetic"
              k1="1"
              result="signedShade"
            />
            <feComposite
              in="SourceGraphic"
              in2="signedShade"
              operator="arithmetic"
              k1="1"
              result="diffuseBase"
            />
            <feColorMatrix
              in="diffuse"
              type="matrix"
              values={`0 0 0 0 1  0 0 0 0 ${foil ? 0.98 : 0.91}  0 0 0 0 ${foil ? 0.94 : 0.76}  ${highlightSlope} 0 0 0 ${-vertical * highlightSlope}`}
              result="brightNormal"
            />
            <feComposite in="brightNormal" in2="SourceAlpha" operator="in" result="brightInk" />
            <feComposite in="brightInk" in2="diffuseBase" operator="over" result="reliefBase" />
          </>
        )}
        {foil && (
          <>
            <feSpecularLighting
              in="heightField"
              result="specular"
              lightingColor="#fffaf0"
              surfaceScale={surfaceScale}
              kernelUnitLength={blur}
              specularConstant={power * 0.42 * (1 - roughness * 0.65)}
              specularExponent={mix(36, 5, roughness)}
            >
              <feDistantLight azimuth={degrees} elevation={source.elevation} />
            </feSpecularLighting>
            <feComposite in="specular" in2="SourceAlpha" operator="in" result="metalHighlights" />
            <feComposite in="metalHighlights" in2="reliefBase" operator="over" result="metalBase" />
          </>
        )}
        {texture > 0 && (
          <>
            <feTurbulence
              type="fractalNoise"
              baseFrequency={1 / Math.max(1, size * 0.018)}
              numOctaves="1"
              seed="7"
              result="grain"
            />
            <feColorMatrix
              in="grain"
              type="matrix"
              values={`${grainSlope} 0 0 0 ${grainIntercept}  ${grainSlope} 0 0 0 ${grainIntercept}  ${grainSlope} 0 0 0 ${grainIntercept}  0 0 0 0 1`}
              result="grainFactor"
            />
            <feComposite
              in={foil ? "metalBase" : "reliefBase"}
              in2="grainFactor"
              operator="arithmetic"
              k1="1"
              result="grainBase"
            />
          </>
        )}
        <feComponentTransfer
          in={texture > 0 ? "grainBase" : foil ? "metalBase" : "reliefBase"}
          result="opaqueColor"
        >
          <feFuncA type="linear" slope="0" intercept="1" />
        </feComponentTransfer>
        <feComposite in="opaqueColor" in2="SourceAlpha" operator="in" result="core" />
        {laser && texture > 0 && (
          <>
            <feColorMatrix
              in="grain"
              type="matrix"
              values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${-texture * 0.22} 0 0 0 1`}
              result="coverageNoise"
            />
            <feComposite in="core" in2="coverageNoise" operator="in" result="engravedCore" />
          </>
        )}
        {/* The lip follows the light projection, raised and recessed forms
            use opposite directions. Cast shadow is outlined only for raised
            or laser-treated surfaces, just like the independent Canvas effect. */}
        <feOffset in="heightField" dx={dx} dy={dy} result="shift" />
        <feComposite in="shift" in2="SourceAlpha" operator="out" result="outerLip" />
        <feFlood floodColor="#fff0c9" floodOpacity={lipOpacity} result="lipTint" />
        <feComposite in="lipTint" in2="outerLip" operator="in" result="lip" />
        {(raised || laser) && (
          <>
            <feOffset in="heightField" dx={-dx * 1.4} dy={-dy * 1.4} result="shadowShift" />
            <feComposite in="shadowShift" in2="SourceAlpha" operator="out" result="outerShadow" />
            <feFlood
              floodColor={color(colors.map((c) => c * 0.2))}
              floodOpacity={shadowOpacity}
              result="shadowTint"
            />
            <feComposite in="shadowTint" in2="outerShadow" operator="in" result="shadow" />
          </>
        )}
        <feComposite
          in={laser && texture > 0 ? "engravedCore" : "core"}
          in2="lip"
          operator="arithmetic"
          k2="1"
          k3="1"
          result="combined"
        />
        {(raised || laser) && (
          <feComposite in="combined" in2="shadow" operator="arithmetic" k2="1" k3="1" />
        )}
      </filter>
    </>
  );
}

/** High precision relief normals for pronounced raised/recessed grooves.
 * The SVG filter operates in the local design coordinate space, with light
 * rotation compensated above. All operations are native SVG filter
 * arithmetic, including the normal-length lookup. */
function PreciseRelief({
  blur,
  depth,
  direction,
  lightX: lx,
  lightY: ly,
  vertical,
  power,
}: {
  blur: number;
  depth: number;
  direction: number;
  lightX: number;
  lightY: number;
  vertical: number;
  power: number;
}) {
  const normalScale = depth * 5;
  const horizontalTap = [-blur, 0];
  const verticalTap = [0, -blur];
  const normalizationTable = Array.from({ length: 65 }, (_, i) =>
    (1 / Math.sqrt(1 + (2 * normalScale * normalScale * i) / 64)).toFixed(6),
  ).join(" ");
  const edgeClamp = "0 0.2 0.4 0.6 0.8 0.8";
  const darkCoefficient = 0.85;
  const nx = -direction * normalScale * lx,
    ny = -direction * normalScale * ly;
  const edgeBound = Math.max(1, Math.abs(nx) + Math.abs(ny) + vertical);
  const edgeScale = edgeBound * power * 1.6;
  function directional(name: string, x: number, y: number, z: number) {
    const nx = -direction * normalScale * x,
      ny = -direction * normalScale * y;
    const bound = Math.max(1, Math.abs(nx) + Math.abs(ny) + z);
    return (
      <>
        <feComposite
          in={nx >= 0 ? "px" : "nx"}
          in2={ny >= 0 ? "py" : "ny"}
          operator="arithmetic"
          k2={Math.abs(nx) / bound}
          k3={Math.abs(ny) / bound}
          k4={z / bound}
          result={name + "Front"}
        />
        <feComposite
          in={nx >= 0 ? "nx" : "px"}
          in2={ny >= 0 ? "ny" : "py"}
          operator="arithmetic"
          k2={Math.abs(nx) / bound}
          k3={Math.abs(ny) / bound}
          result={name + "Back"}
        />
        <feComposite
          in={name + "Front"}
          in2="normalization"
          operator="arithmetic"
          k1="1"
          result={name + "FrontNormalized"}
        />
        <feComposite
          in={name + "Back"}
          in2="normalization"
          operator="arithmetic"
          k1="1"
          result={name + "BackNormalized"}
        />
      </>
    );
  }
  return (
    <>
      {/* Exact signed central finite differences, then normalize the
            heightfield normal with an SVG component-transfer lookup table.
            This preserves sharp opposed edges at grazing light, instead of
            losing negative light on a clamped diffuse lighting primitive. */}
      <feOffset in="heightField" dx={horizontalTap[0]} dy={horizontalTap[1]} result="rightAlpha" />
      <feOffset in="heightField" dx={-horizontalTap[0]} dy={-horizontalTap[1]} result="leftAlpha" />
      <feOffset in="heightField" dx={verticalTap[0]} dy={verticalTap[1]} result="downAlpha" />
      <feOffset in="heightField" dx={-verticalTap[0]} dy={-verticalTap[1]} result="upAlpha" />
      <feComposite
        in="rightAlpha"
        in2="leftAlpha"
        operator="arithmetic"
        k2="1"
        k3="-1"
        result="px"
      />
      <feComposite
        in="leftAlpha"
        in2="rightAlpha"
        operator="arithmetic"
        k2="1"
        k3="-1"
        result="nx"
      />
      <feComposite in="downAlpha" in2="upAlpha" operator="arithmetic" k2="1" k3="-1" result="py" />
      <feComposite in="upAlpha" in2="downAlpha" operator="arithmetic" k2="1" k3="-1" result="ny" />
      <feComposite in="px" in2="nx" operator="arithmetic" k2="1" k3="1" result="absX" />
      <feComposite in="py" in2="ny" operator="arithmetic" k2="1" k3="1" result="absY" />
      <feComposite in="absX" in2="absX" operator="arithmetic" k1="1" result="squareX" />
      <feComposite in="absY" in2="absY" operator="arithmetic" k1="1" result="squareY" />
      <feComposite
        in="squareX"
        in2="squareY"
        operator="arithmetic"
        k2="0.5"
        k3="0.5"
        result="normalLength"
      />
      <feComponentTransfer in="normalLength" result="normalization">
        <feFuncA type="table" tableValues={normalizationTable} />
      </feComponentTransfer>
      {directional("diffuse", lx, ly, vertical)}
      <feComposite
        in="diffuseFrontNormalized"
        in2="diffuseBackNormalized"
        operator="arithmetic"
        k2={edgeScale}
        k3={-edgeScale}
        k4={-vertical * power * 1.6}
        result="positiveRaw"
      />
      <feComposite
        in="diffuseBackNormalized"
        in2="diffuseFrontNormalized"
        operator="arithmetic"
        k2={edgeScale}
        k3={-edgeScale}
        k4={vertical * power * 1.6}
        result="negativeRaw"
      />
      <feComponentTransfer in="positiveRaw" result="positiveEdge">
        <feFuncA type="table" tableValues={edgeClamp} />
      </feComponentTransfer>
      <feComponentTransfer in="negativeRaw" result="negativeEdge">
        <feFuncA type="table" tableValues={edgeClamp} />
      </feComponentTransfer>
      <feColorMatrix
        in="negativeEdge"
        type="matrix"
        values={`0 0 0 ${-darkCoefficient} 1  0 0 0 ${-darkCoefficient} 1  0 0 0 ${-darkCoefficient} 1  0 0 0 0 1`}
        result="shadeFactor"
      />
      <feComposite
        in="SourceGraphic"
        in2="shadeFactor"
        operator="arithmetic"
        k1="1"
        result="diffuseBase"
      />
      <feColorMatrix
        in="positiveEdge"
        type="matrix"
        values="0 0 0 0 1  0 0 0 0 0.91  0 0 0 0 0.76  0 0 0 0.56 0"
        result="brightNormal"
      />
      <feComposite in="brightNormal" in2="SourceAlpha" operator="in" result="brightInk" />
      <feComposite in="brightInk" in2="diffuseBase" operator="over" result="reliefBase" />
    </>
  );
}
