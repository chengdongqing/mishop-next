import { shadePbr, surfaceAlpha, surfacePattern, type Vec3 } from "material-lattice";
import type { Lighting, Material, TextLayer } from "../core/scene.js";
import { svg, urlRef } from "./dom.js";
import { resolveMaterial, resolveLighting, type ResolvedMaterial, type ResolvedLighting } from "../webgpu/material-parameters.js";
import { isProceduralFinish, proceduralChannel } from "../webgpu/procedural-material.js";

// Flatten conditional and repeated SVG filter primitives. No JSX/runtime dependency.
type FilterChild = Node | FilterChild[] | false | null | undefined | string;
function nodes(...children: FilterChild[]): Node[] {
  const result: Node[] = [];
  for (const child of children) {
    if (Array.isArray(child)) result.push(...nodes(...child));
    else if (child instanceof Node) result.push(child);
  }
  return result;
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

export function materialPaint(
  defs: SVGDefsElement,
  id: string,
  value: Material,
  light: Lighting | undefined,
  size: number,
  rotation = 0,
  geometry?: Pick<TextLayer, "width" | "height" | "inkTransform">,
  maps?: Record<string,string>,
) {
  const effect = resolveMaterial(value);
  const source = resolveLighting(effect.lighting ?? light);
  if (isProceduralFinish(effect.finish)) return proceduralPaint(defs, id, effect, source, size, rotation, geometry,maps);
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
  defs.append(
    ...nodes(
      nodes(
        foil &&
          svg(
            "linearGradient",
            {
              id: "metal-" + id,
              gradientUnits: "userSpaceOnUse",
              x1: phase,
              y1: "0",
              x2: phase + reflectionPeriod,
              y2: "0",
              spreadMethod: "repeat",
              gradientTransform: `rotate(${Number(reflectionAngle.toFixed(4))})`,
            },
            nodes(
              Array.from({ length: 17 }, (_, i) => i / 16).map((offset) =>
                svg("stop", { offset: offset, "stop-color": metallicColor(offset) }),
              ),
            ),
          ),
        svg(
          "filter",
          {
            id: "relief-" + id,
            x: "-45%",
            y: "-60%",
            width: "190%",
            height: "220%",
            "color-interpolation-filters": "sRGB",
          },
          nodes(
            foil || (raised && roughness < 0.1)
              ? svg("feGaussianBlur", {
                  in: "SourceAlpha",
                  stdDeviation: blur,
                  result: "heightField",
                })
              : nodes(
                  " ",
                  svg("feComposite", {
                    in: "SourceAlpha",
                    in2: "SourceAlpha",
                    operator: "arithmetic",
                    k2: "0.5",
                    result: "height0",
                  }),
                  [
                    [blur, blur],
                    [-blur, -blur],
                    [blur, -blur],
                    [-blur, blur],
                  ].map(([x, y], i) =>
                    nodes(
                      svg("feOffset", {
                        in: "SourceAlpha",
                        dx: x,
                        dy: y,
                        result: "alphaSample" + i,
                      }),
                      svg("feComposite", {
                        in: "height" + i,
                        in2: "alphaSample" + i,
                        operator: "arithmetic",
                        k2: "1",
                        k3: "0.125",
                        result: i === 3 ? "heightField" : "height" + (i + 1),
                      }),
                    ),
                  ),
                ),
            exactRelief
              ? PreciseRelief({
                  blur: blur,
                  depth: depth,
                  direction: direction,
                  lightX: Math.cos(radians) * horizontal,
                  lightY: Math.sin(radians) * horizontal,
                  vertical: vertical,
                  power: power,
                })
              : nodes(
                  svg(
                    "feDiffuseLighting",
                    {
                      in: "heightField",
                      result: "diffuse",
                      "lighting-color": "#ffffff",
                      surfaceScale: surfaceScale,
                      kernelUnitLength: blur,
                      diffuseConstant: "1",
                    },
                    nodes(svg("feDistantLight", { azimuth: degrees, elevation: source.elevation })),
                  ),
                  svg(
                    "feDiffuseLighting",
                    {
                      in: "heightField",
                      result: "backDiffuse",
                      "lighting-color": "#ffffff",
                      surfaceScale: surfaceScale,
                      kernelUnitLength: blur,
                      diffuseConstant: "1",
                    },
                    nodes(
                      svg("feDistantLight", {
                        azimuth: degrees + 180,
                        elevation: -source.elevation,
                      }),
                    ),
                  ),
                  svg(
                    "feComponentTransfer",
                    { in: "diffuse", result: "shadeFactor" },
                    nodes(
                      svg("feFuncR", {
                        type: "linear",
                        slope: diffuseSlope,
                        intercept: 1 - vertical * diffuseSlope,
                      }),
                      svg("feFuncG", {
                        type: "linear",
                        slope: diffuseSlope,
                        intercept: 1 - vertical * diffuseSlope,
                      }),
                      svg("feFuncB", {
                        type: "linear",
                        slope: diffuseSlope,
                        intercept: 1 - vertical * diffuseSlope,
                      }),
                    ),
                  ),
                  svg(
                    "feComponentTransfer",
                    { in: "backDiffuse", result: "backShade" },
                    nodes(
                      svg("feFuncR", { type: "linear", slope: -diffuseSlope, intercept: "1" }),
                      svg("feFuncG", { type: "linear", slope: -diffuseSlope, intercept: "1" }),
                      svg("feFuncB", { type: "linear", slope: -diffuseSlope, intercept: "1" }),
                    ),
                  ),
                  svg("feComposite", {
                    in: "shadeFactor",
                    in2: "backShade",
                    operator: "arithmetic",
                    k1: "1",
                    result: "signedShade",
                  }),
                  svg("feComposite", {
                    in: "SourceGraphic",
                    in2: "signedShade",
                    operator: "arithmetic",
                    k1: "1",
                    result: "diffuseBase",
                  }),
                  svg("feColorMatrix", {
                    in: "diffuse",
                    type: "matrix",
                    values: `0 0 0 0 1  0 0 0 0 ${foil ? 0.98 : 0.91}  0 0 0 0 ${foil ? 0.94 : 0.76}  ${highlightSlope} 0 0 0 ${-vertical * highlightSlope}`,
                    result: "brightNormal",
                  }),
                  svg("feComposite", {
                    in: "brightNormal",
                    in2: "SourceAlpha",
                    operator: "in",
                    result: "brightInk",
                  }),
                  svg("feComposite", {
                    in: "brightInk",
                    in2: "diffuseBase",
                    operator: "over",
                    result: "reliefBase",
                  }),
                ),
            foil &&
              nodes(
                svg(
                  "feSpecularLighting",
                  {
                    in: "heightField",
                    result: "specular",
                    "lighting-color": "#fffaf0",
                    surfaceScale: surfaceScale,
                    kernelUnitLength: blur,
                    specularConstant: power * 0.42 * (1 - roughness * 0.65),
                    specularExponent: mix(36, 5, roughness),
                  },
                  nodes(svg("feDistantLight", { azimuth: degrees, elevation: source.elevation })),
                ),
                svg("feComposite", {
                  in: "specular",
                  in2: "SourceAlpha",
                  operator: "in",
                  result: "metalHighlights",
                }),
                svg("feComposite", {
                  in: "metalHighlights",
                  in2: "reliefBase",
                  operator: "over",
                  result: "metalBase",
                }),
              ),
            texture > 0 &&
              nodes(
                svg("feTurbulence", {
                  type: "fractalNoise",
                  baseFrequency: 1 / Math.max(1, size * 0.018),
                  numOctaves: "1",
                  seed: "7",
                  result: "grain",
                }),
                svg("feColorMatrix", {
                  in: "grain",
                  type: "matrix",
                  values: `${grainSlope} 0 0 0 ${grainIntercept}  ${grainSlope} 0 0 0 ${grainIntercept}  ${grainSlope} 0 0 0 ${grainIntercept}  0 0 0 0 1`,
                  result: "grainFactor",
                }),
                svg("feComposite", {
                  in: foil ? "metalBase" : "reliefBase",
                  in2: "grainFactor",
                  operator: "arithmetic",
                  k1: "1",
                  result: "grainBase",
                }),
              ),
            svg(
              "feComponentTransfer",
              {
                in: texture > 0 ? "grainBase" : foil ? "metalBase" : "reliefBase",
                result: "opaqueColor",
              },
              nodes(svg("feFuncA", { type: "linear", slope: "0", intercept: "1" })),
            ),
            svg("feComposite", {
              in: "opaqueColor",
              in2: "SourceAlpha",
              operator: "in",
              result: "core",
            }),
            laser &&
              texture > 0 &&
              nodes(
                svg("feColorMatrix", {
                  in: "grain",
                  type: "matrix",
                  values: `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${-texture * 0.22} 0 0 0 1`,
                  result: "coverageNoise",
                }),
                svg("feComposite", {
                  in: "core",
                  in2: "coverageNoise",
                  operator: "in",
                  result: "engravedCore",
                }),
              ),
            svg("feOffset", { in: "heightField", dx: dx, dy: dy, result: "shift" }),
            svg("feComposite", {
              in: "shift",
              in2: "SourceAlpha",
              operator: "out",
              result: "outerLip",
            }),
            svg("feFlood", {
              "flood-color": "#fff0c9",
              "flood-opacity": lipOpacity,
              result: "lipTint",
            }),
            svg("feComposite", { in: "lipTint", in2: "outerLip", operator: "in", result: "lip" }),
            (raised || laser) &&
              nodes(
                svg("feOffset", {
                  in: "heightField",
                  dx: -dx * 1.4,
                  dy: -dy * 1.4,
                  result: "shadowShift",
                }),
                svg("feComposite", {
                  in: "shadowShift",
                  in2: "SourceAlpha",
                  operator: "out",
                  result: "outerShadow",
                }),
                svg("feFlood", {
                  "flood-color": color(colors.map((c) => c * 0.2)),
                  "flood-opacity": shadowOpacity,
                  result: "shadowTint",
                }),
                svg("feComposite", {
                  in: "shadowTint",
                  in2: "outerShadow",
                  operator: "in",
                  result: "shadow",
                }),
              ),
            svg("feComposite", {
              in: laser && texture > 0 ? "engravedCore" : "core",
              in2: "lip",
              operator: "arithmetic",
              k2: "1",
              k3: "1",
              result: "combined",
            }),
            (raised || laser) &&
              svg("feComposite", {
                in: "combined",
                in2: "shadow",
                operator: "arithmetic",
                k2: "1",
                k3: "1",
              }),
          ),
        ),
      ),
    ),
  );
  return {
    fill: foil ? urlRef("metal-" + id) : effect.color,
    filter: urlRef("relief-" + id),
    opacity: (effect.intensity / 100) * (1 - effect.texture / 125),
  };
}

/** Sample the same world-space reflection field as the Canvas shader into
 * a continuous vector gradient, with an elongated procedural grain and
 * directional alpha-height lighting. No rasterized glyph or bitmap texture. */
function proceduralPaint(
  defs: SVGDefsElement,
  id: string,
  effect: ResolvedMaterial,
  light: ResolvedLighting,
  size: number,
  rotation: number,
  geometry?: Pick<TextLayer, "width" | "height" | "inkTransform">,
  maps?: Record<string,string>,
) {
  const radians = light.angle * Math.PI / 180;
  const elevation = light.elevation * Math.PI / 180;
  const horizontal = Math.cos(elevation), vertical = Math.sin(elevation);
  const lx = Math.cos(radians) * horizontal, ly = Math.sin(radians) * horizontal;
  const base = rgb(effect.color), power = light.power / 100, roughness = effect.roughness / 100;
  const depth = Math.abs(effect.depth) / 100;
  const direction = effect.finish === "custom" ? Math.sign(effect.depth) || 1 : 1;
  const scale = Math.max(1, size);
  const normal = Math.hypot(0.72, 0.34);
  const wx = 0.72 / normal, wy = 0.34 / normal;
  const theta = rotation * Math.PI / 180;
  const ax = wx * Math.cos(theta) + wy * Math.sin(theta);
  const ay = -wx * Math.sin(theta) + wy * Math.cos(theta);
  const [a, b, c, d, tx, ty] = geometry?.inkTransform ?? [1, 0, 0, 1, 0, 0];
  const gx = ax * a + ay * b, gy = ax * c + ay * d;
  const origin = ax * tx + ay * ty;
  const length2 = Math.max(0.00001, gx * gx + gy * gy);
  const width = geometry?.width ?? scale * 6, height = geometry?.height ?? scale * 2;
  const projections = [0, ax * width, ay * height, ax * width + ay * height];
  const start = Math.min(...projections) - scale;
  const end = Math.max(...projections) + scale;
  const span = Math.max(scale, end - start);
  const count = Math.min(512, Math.max(64, Math.ceil(span / scale * 32)));
  const gradient = svg(
    "linearGradient",
    {
      id: "surface-" + id, gradientUnits: "userSpaceOnUse",
      x1: (start-origin)*gx/length2, y1: (start-origin)*gy/length2,
      x2: (end-origin)*gx/length2, y2: (end-origin)*gy/length2,
      spreadMethod: "pad", "color-interpolation": "sRGB",
    },
    Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count, distance = (start + span * t) / scale;
      if(effect.surface){
        const surface=effect.surface, uvx=wx*distance,uvy=wy*distance;
        const pattern=surfacePattern(surface.pattern,uvx,uvy,surface.textureScale,surface.textureAngle);
        const lit=shadePbr(base.map(c=>c*(1+(pattern-.5)*effect.texture/100*1.15)) as unknown as Vec3,[0,0,1],[lx,ly,vertical],[0,0,1],(effect.metallic??0)/100,roughness,surface,power);
        return svg("stop",{offset:t,"stop-color":color(lit.map((c,i)=>mix(c,.64+.22*Math.cos(2*Math.PI*(uvx*.52+uvy*.23+lx*.64-ly*.31+i/3)),(effect.iridescence??0)/100*power*.6)))});
      }
      return svg("stop", {
        offset: t, "stop-color": color(base.map((value, channel) =>
          proceduralChannel(effect.finish, value, channel, wx * distance, wy * distance, lx, ly, power, roughness, 0, 0, (effect.metallic ?? 0) / 100, (effect.iridescence ?? 0) / 100))),
      });
    }),
  );
  const surface=effect.surface;
  const amount = effect.texture / 100 * (surface?.pattern==="stone"||surface?.pattern==="leather" ? 0.7 : 0.23);
  const frequency=surface?.pattern==="wood" ? "0.04 0.35" : surface?.pattern==="fabric"?"0.8 0.8":surface?.pattern && surface.pattern!=="none"?"0.15 0.22":`${0.5 / Math.max(1, scale)} ${1 / Math.max(1, scale / 180)}`;
  const radius = scale * depth * (effect.finish === "custom" ? 0.065 : 0.022);
  const blur = Math.max(0.65, radius * (0.22 + roughness * 0.6));
  const localAngle = light.angle - rotation + (direction < 0 ? 180 : 0);
  const slope = power * 1.6 * 0.7;
  const titanium = effect.finish === "titanium";
  const lip = power * depth * 0.45;
  const relief = radius * Math.min(1.414, horizontal * 1.414);
  const dx = Math.cos(localAngle * Math.PI / 180) * horizontal * relief;
  const dy = Math.sin(localAngle * Math.PI / 180) * horizontal * relief;
  const mapTile=Math.max(1,scale*100/(surface?.textureScale??100));
  function tiled(slot:string) {
    return maps?.[slot] ? nodes(
      svg("feImage",{href:maps[slot],x:0,y:0,width:mapTile,height:mapTile,preserveAspectRatio:"none",result:slot+"Tile"}),
      svg("feTile",{in:slot+"Tile",result:slot+"Repeated"}),
    ) : [];
  }
  const filtersForMaps=surface&&maps ? nodes(
    tiled("height"),tiled("normal"),tiled("occlusion"),tiled("roughness"),tiled("metallic"),tiled("emission"),tiled("opacity"),
  ):[];
  const filter = svg("filter", {
    id: "relief-" + id, x: "-12%", y: "-20%", width: "124%", height: "140%",
    "color-interpolation-filters": "sRGB",
  }, nodes(
    filtersForMaps,
    amount > 0 && nodes(
      svg("feTurbulence", {type: "fractalNoise", baseFrequency: frequency, numOctaves: 1, seed: 7, result: "grain"}),
      svg("feColorMatrix", {in: "grain", type: "matrix", values: "1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1", result: "grainTint"}),
      svg("feComposite", {in: "SourceGraphic", in2: "grainTint", operator: "arithmetic", k1: amount, k2: 1-amount/2, result: "textured"}),
    ),
    svg("feGaussianBlur", {in: "SourceAlpha", stdDeviation: blur, result: "heightField"}),
    svg("feDiffuseLighting", {in: "heightField", surfaceScale: depth * blur * (titanium ? 2.5 : 5), kernelUnitLength: blur, "lighting-color": "#ffffff", diffuseConstant: 1, result: "surfaceLight"}, [
      svg("feDistantLight", {azimuth: localAngle, elevation: light.elevation})
    ]),
    titanium
      ? svg("feComposite", {in: amount > 0 ? "textured" : "SourceGraphic", in2: "surfaceLight", operator: "arithmetic", k1: slope, k2: 1-vertical*slope, result: "lit"})
      : nodes(
        svg("feComponentTransfer", {in: "surfaceLight", result: "shade"}, (["feFuncR", "feFuncG", "feFuncB"] as const).map(channel =>
          svg(channel, {type: "linear", slope, intercept: 1-vertical*slope}))),
        svg("feComposite", {in: amount > 0 ? "textured" : "SourceGraphic", in2: "shade", operator: "arithmetic", k1: 1, result: "shaded"}),
        svg("feColorMatrix", {in: "surfaceLight", type: "matrix", values: `0 0 0 0 1  0 0 0 0 0.98  0 0 0 0 0.94  ${slope*0.45} 0 0 0 ${-vertical*slope*0.45}`, result: "edgeHighlight"}),
        svg("feComposite", {in: "edgeHighlight", in2: "SourceAlpha", operator: "in", result: "edgeInk"}),
        svg("feComposite", {in: "edgeInk", in2: "shaded", operator: "over", result: "lit"}),
      ),
    surface&&maps?.height&&nodes(
      svg("feColorMatrix",{in:"heightRepeated",type:"matrix",values:"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0",result:"bumpAlpha"}),
      svg("feDiffuseLighting",{in:"bumpAlpha",surfaceScale:surface.heightStrength/10,kernelUnitLength:1,result:"mapBump","lighting-color":"#fff",diffuseConstant:1},[svg("feDistantLight",{azimuth:localAngle,elevation:light.elevation})]),
      svg("feComposite",{in:"lit",in2:"mapBump",operator:"arithmetic",k1:.7,k2:.5,result:"bumpLit"}),
    ),
    surface&&maps?.normal&&nodes(
      svg("feColorMatrix",{in:"normalRepeated",type:"matrix",values:`${lx*.6} ${ly*.6} ${vertical*.6} 0 ${.7-.3*(lx+ly+vertical)}  ${lx*.6} ${ly*.6} ${vertical*.6} 0 ${.7-.3*(lx+ly+vertical)}  ${lx*.6} ${ly*.6} ${vertical*.6} 0 ${.7-.3*(lx+ly+vertical)}  0 0 0 0 1`,result:"normalLight"}),
      svg("feComposite",{in:maps.height?"bumpLit":"lit",in2:"normalLight",operator:"arithmetic",k1:surface.normalStrength/100,k2:1-surface.normalStrength/100,result:"normalLit"}),
    ),
    surface&&maps?.occlusion&&svg("feComposite",{in:maps.normal?"normalLit":maps.height?"bumpLit":"lit",in2:"occlusionRepeated",operator:"arithmetic",k1:.7,k2:.3,result:"aoLit"}),
    surface&&maps?.roughness&&svg("feComposite",{in:maps.occlusion?"aoLit":maps.normal?"normalLit":maps.height?"bumpLit":"lit",in2:"roughnessRepeated",operator:"arithmetic",k1:-.22,k2:1.1,result:"roughLit"}),
    surface&&maps?.metallic&&svg("feComposite",{in:maps.roughness?"roughLit":maps.occlusion?"aoLit":maps.normal?"normalLit":maps.height?"bumpLit":"lit",in2:"metallicRepeated",operator:"arithmetic",k1:.18,k2:.82,result:"metalLit"}),
    surface&&maps?.emission&&surface.emission>0&&svg("feComposite",{in:maps.metallic?"metalLit":maps.roughness?"roughLit":maps.occlusion?"aoLit":maps.normal?"normalLit":maps.height?"bumpLit":"lit",in2:"emissionRepeated",operator:"arithmetic",k2:1,k3:surface.emission/100,result:"emitted"}),
    svg("feComponentTransfer", {in: surface&&maps?.emission&&surface.emission>0?"emitted":maps?.metallic?"metalLit":maps?.roughness?"roughLit":maps?.occlusion?"aoLit":maps?.normal?"normalLit":maps?.height?"bumpLit":"lit", result: "opaqueColor"}, [svg("feFuncA", {type: "linear", slope: 0, intercept: 1})]),
    svg("feComposite", {in: "opaqueColor", in2: "SourceAlpha", operator: "in", result: "core"}),
    svg("feOffset", {in: "heightField", dx, dy, result: "shift"}),
    svg("feComposite", {in: "shift", in2: "SourceAlpha", operator: "out", result: "lipMask"}),
    svg("feFlood", {"flood-color": "#fff0c9", "flood-opacity": lip, result: "lipColor"}),
    svg("feComposite", {in: "lipColor", in2: "lipMask", operator: "in", result: "edgeLip"}),
    svg("feComposite", {in: "core", in2: "edgeLip", operator: "arithmetic", k2: 1, k3: 1,result:"combinedMaterial"}),
    surface&&maps?.opacity&&nodes(
      svg("feColorMatrix",{in:"opacityRepeated",type:"matrix",values:"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0",result:"opacityAlpha"}),
      svg("feComposite",{in:"combinedMaterial",in2:"opacityAlpha",operator:"in"}),
    ),
  ));
  defs.append(gradient, filter);
  let fill=urlRef("surface-" + id);
  if(surface&&maps?.baseColor){
    const tile=Math.max(1,scale*100/surface.textureScale);
    const pattern=svg("pattern",{id:"map-"+id,patternUnits:"userSpaceOnUse",width:tile,height:tile,patternTransform:`rotate(${surface.textureAngle})`},[
      svg("rect",{width:tile,height:tile,fill:effect.color}),
      svg("image",{href:maps.baseColor,width:tile,height:tile,preserveAspectRatio:"none",style:"mix-blend-mode:multiply"}),
    ]);
    defs.append(pattern);fill=urlRef("map-"+id);
  }
  return { fill, filter: urlRef("relief-" + id), opacity: effect.intensity / 100 * (surface?surfaceAlpha(surface):1) };
}

// The absolute slope is an alpha-only image. Squaring it by feeding the
// entire slope graph into both sides of feComposite doubles the work along
// each downstream branch, particularly with multiple live SVG <use> views.
// Map each 8-bit sample to its nearest squared byte once. Keep results just
// inside the byte bin so float parsing + truncation cannot drop a level.
const squareAlpha = Array.from({ length: 256 }, (_, i) => {
  const byte = Math.round((i * i) / 255);
  return byte === 0 || byte === 255 ? byte / 255 : (byte + 0.01) / 255;
}).join(" ");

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
    return nodes(
      svg("feComposite", {
        in: nx >= 0 ? "px" : "nx",
        in2: ny >= 0 ? "py" : "ny",
        operator: "arithmetic",
        k2: Math.abs(nx) / bound,
        k3: Math.abs(ny) / bound,
        k4: z / bound,
        result: name + "Front",
      }),
      svg("feComposite", {
        in: nx >= 0 ? "nx" : "px",
        in2: ny >= 0 ? "ny" : "py",
        operator: "arithmetic",
        k2: Math.abs(nx) / bound,
        k3: Math.abs(ny) / bound,
        result: name + "Back",
      }),
      svg("feComposite", {
        in: name + "Front",
        in2: "normalization",
        operator: "arithmetic",
        k1: "1",
        result: name + "FrontNormalized",
      }),
      svg("feComposite", {
        in: name + "Back",
        in2: "normalization",
        operator: "arithmetic",
        k1: "1",
        result: name + "BackNormalized",
      }),
    );
  }
  return nodes(
    svg("feOffset", {
      in: "heightField",
      dx: horizontalTap[0],
      dy: horizontalTap[1],
      result: "rightAlpha",
    }),
    svg("feOffset", {
      in: "heightField",
      dx: -horizontalTap[0],
      dy: -horizontalTap[1],
      result: "leftAlpha",
    }),
    svg("feOffset", {
      in: "heightField",
      dx: verticalTap[0],
      dy: verticalTap[1],
      result: "downAlpha",
    }),
    svg("feOffset", {
      in: "heightField",
      dx: -verticalTap[0],
      dy: -verticalTap[1],
      result: "upAlpha",
    }),
    svg("feComposite", {
      in: "rightAlpha",
      in2: "leftAlpha",
      operator: "arithmetic",
      k2: "1",
      k3: "-1",
      result: "px",
    }),
    svg("feComposite", {
      in: "leftAlpha",
      in2: "rightAlpha",
      operator: "arithmetic",
      k2: "1",
      k3: "-1",
      result: "nx",
    }),
    svg("feComposite", {
      in: "downAlpha",
      in2: "upAlpha",
      operator: "arithmetic",
      k2: "1",
      k3: "-1",
      result: "py",
    }),
    svg("feComposite", {
      in: "upAlpha",
      in2: "downAlpha",
      operator: "arithmetic",
      k2: "1",
      k3: "-1",
      result: "ny",
    }),
    svg("feComposite", {
      in: "px",
      in2: "nx",
      operator: "arithmetic",
      k2: "1",
      k3: "1",
      result: "absX",
    }),
    svg("feComposite", {
      in: "py",
      in2: "ny",
      operator: "arithmetic",
      k2: "1",
      k3: "1",
      result: "absY",
    }),
    ...["X", "Y"].map((axis) =>
      svg("feComponentTransfer", { in: "abs" + axis, result: "square" + axis }, [
        svg("feFuncA", { type: "discrete", tableValues: squareAlpha }),
      ]),
    ),
    svg("feComposite", {
      in: "squareX",
      in2: "squareY",
      operator: "arithmetic",
      k2: "0.5",
      k3: "0.5",
      result: "normalLength",
    }),
    svg(
      "feComponentTransfer",
      { in: "normalLength", result: "normalization" },
      nodes(svg("feFuncA", { type: "table", tableValues: normalizationTable })),
    ),
    directional("diffuse", lx, ly, vertical),
    svg("feComposite", {
      in: "diffuseFrontNormalized",
      in2: "diffuseBackNormalized",
      operator: "arithmetic",
      k2: edgeScale,
      k3: -edgeScale,
      k4: -vertical * power * 1.6,
      result: "positiveRaw",
    }),
    svg("feComposite", {
      in: "diffuseBackNormalized",
      in2: "diffuseFrontNormalized",
      operator: "arithmetic",
      k2: edgeScale,
      k3: -edgeScale,
      k4: vertical * power * 1.6,
      result: "negativeRaw",
    }),
    svg(
      "feComponentTransfer",
      { in: "positiveRaw", result: "positiveEdge" },
      nodes(svg("feFuncA", { type: "table", tableValues: edgeClamp })),
    ),
    svg(
      "feComponentTransfer",
      { in: "negativeRaw", result: "negativeEdge" },
      nodes(svg("feFuncA", { type: "table", tableValues: edgeClamp })),
    ),
    svg("feColorMatrix", {
      in: "negativeEdge",
      type: "matrix",
      values: `0 0 0 ${-darkCoefficient} 1  0 0 0 ${-darkCoefficient} 1  0 0 0 ${-darkCoefficient} 1  0 0 0 0 1`,
      result: "shadeFactor",
    }),
    svg("feComposite", {
      in: "SourceGraphic",
      in2: "shadeFactor",
      operator: "arithmetic",
      k1: "1",
      result: "diffuseBase",
    }),
    svg("feColorMatrix", {
      in: "positiveEdge",
      type: "matrix",
      values: "0 0 0 0 1  0 0 0 0 0.91  0 0 0 0 0.76  0 0 0 0.56 0",
      result: "brightNormal",
    }),
    svg("feComposite", {
      in: "brightNormal",
      in2: "SourceAlpha",
      operator: "in",
      result: "brightInk",
    }),
    svg("feComposite", {
      in: "brightInk",
      in2: "diffuseBase",
      operator: "over",
      result: "reliefBase",
    }),
  );
}
