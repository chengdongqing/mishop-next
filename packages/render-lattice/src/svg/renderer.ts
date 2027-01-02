import { resolveShadow } from "../core/shadow.js";
import { layerBounds } from "../core/interaction.js";
import { BrowserFontResources, fontFaceCss } from "../browser/fonts.js";
import { layerAffine } from "../core/affine.js";
import { positionRuns, colorStops } from "../canvas/text/draw.js";
import { measureContext, style } from "../canvas/text/metrics.js";
import { palette, neonFrame, isAuthoredNeon, neonGradientTrack } from "../core/neon.js";
import type {
  AssetSource,
  BaseLayer,
  GroupLayer,
  ImageLayer,
  Layer,
  Mask,
  SceneDocument,
  ShapeLayer,
  TextLayer,
} from "../core/scene.js";
import { validateScene } from "../core/scene.js";
import type {
  CaptureOptions,
  CaptureResult,
  Renderer,
  RenderRequest,
  RenderTarget,
} from "../core/renderer.js";
import type { Size } from "../core/types.js";
import { layoutText } from "../canvas/text/layout.js";
import { textInkBounds } from "../canvas/text.js";
import { layoutCurve } from "../canvas/text/curve.js";
import { fontReady } from "../canvas/text/metrics.js";

import { imagePlacement } from "../canvas/image.js";
import { svg, textNode, hrefRef, urlRef } from "./dom.js";
import { shapeElement } from "./shapes.js";
import { projectSvg } from "./perspective.js";
import { materialPaint } from "./material.js";
import { RetainedSvgLayer, type PreparedSvgContent } from "./retained.js";
import { fitSvgViewport, clearSvgViewport } from "./viewport.js";

let namespace = 0;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
type ResolvedAsset = AssetSource & Size;
function cancellation(request: RenderRequest) {
  if (request.signal?.aborted) throw new DOMException("Rendering aborted", "AbortError");
}
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error("Image could not be loaded"));
    image.src = url;
  });
}
async function dataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const response = await fetch(url);
  if (!response.ok) throw Error("Could not embed SVG asset");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
class SvgDocumentBuilder {
  readonly root = svg("svg");
  readonly defs = svg("defs");
  textMaterial?: PreparedSvgContent["material"];
  private counter = 0;
  private readonly prefix = "rl-svg-" + namespace++ + "-";
  private resolved = new Map<string, Promise<ResolvedAsset>>();
  private embeddedFonts = new Set<string>();
  readonly timeUpdates: Array<(time: number) => void> = [];
  constructor(
    private request: RenderRequest,
    private embed: boolean,
    private fonts: BrowserFontResources,
    private live = false,
    private retained = false,
  ) {
    const { width, height } = request.scene;
    this.root.setAttribute("viewBox", `0 0 ${width} ${height}`);
    this.root.setAttribute("width", String(width));
    this.root.setAttribute("height", String(height));
    this.root.setAttribute("overflow", "hidden");
    this.root.append(this.defs);
  }
  id() {
    return this.prefix + this.counter++;
  }
  asset(id: string) {
    let result = this.resolved.get(id);
    if (!result) {
      result = (async () => {
        const source = await this.request.assets.resolve(id);
        cancellation(this.request);
        const url = this.embed ? await dataUrl(source.url) : source.url;
        if (source.width && source.height)
          return { ...source, url, width: source.width, height: source.height };
        const image = await loadImage(url);
        cancellation(this.request);
        return { ...source, url, width: image.naturalWidth, height: image.naturalHeight };
      })();
      this.resolved.set(id, result);
    }
    return result;
  }
  async image(layer: Pick<ImageLayer, "assetId" | "width" | "height" | "fit" | "crop">) {
    const asset = await this.asset(layer.assetId);
    const { source: s, destination: d } = imagePlacement(asset, layer, layer.fit, layer.crop);
    return svg(
      "svg",
      {
        x: d.left,
        y: d.top,
        width: d.width,
        height: d.height,
        viewBox: `${s.left} ${s.top} ${s.width} ${s.height}`,
        preserveAspectRatio: "none",
        overflow: "hidden",
      },
      [
        svg("image", {
          href: asset.url,
          width: asset.width,
          height: asset.height,
          preserveAspectRatio: "none",
        }),
      ],
    );
  }
  async masked(content: SVGElement, layer: Size, mask: Mask) {
    const id = this.id(),
      r = mask.rect ?? { left: 0, top: 0, width: layer.width, height: layer.height };
    if (!(r.width > 0 && r.height > 0)) throw Error("Invalid mask rectangle");
    const node = svg("mask", {
      id,
      maskUnits: "userSpaceOnUse",
      maskContentUnits: "userSpaceOnUse",
      x: 0,
      y: 0,
      width: layer.width,
      height: layer.height,
      "mask-type": mask.invert ? "luminance" : "alpha",
    });
    if (mask.invert)
      node.append(svg("rect", { width: layer.width, height: layer.height, fill: "#fff" }));
    let shape: SVGElement;
    if (mask.assetId) {
      const asset = await this.asset(mask.assetId);
      shape = svg("image", {
        href: asset.url,
        width: r.width,
        height: r.height,
        preserveAspectRatio: "none",
      });
      if (mask.invert) {
        const ink = this.id();
        this.defs.append(
          svg("filter", { id: ink }, [
            svg("feColorMatrix", {
              type: "matrix",
              values: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0",
            }),
          ]),
        );
        shape.setAttribute("filter", urlRef(ink));
      }
    } else {
      shape = shapeElement(mask.shape ?? (mask.path ? "path" : "rect"), r.width, r.height, mask);
      shape.setAttribute("fill", mask.invert ? "#000" : "#fff");
    }
    shape.setAttribute("transform", `translate(${r.left} ${r.top})`);
    node.append(shape);
    this.defs.append(node);
    return svg("g", { mask: urlRef(id) }, [content]);
  }
  shadow(content: SVGElement, layer: BaseLayer) {
    const s = layer.shadow;
    if (!s) return content;
    const id = this.id(),
      { dx, dy, blur, opacity } = resolveShadow(s, this.request.scene.lighting);
    const bounds = layerBounds(layer as Layer),
      padding = Math.max(1, blur * 4 + Math.abs(dx) + Math.abs(dy));
    const extent =
      layer instanceof Object && "layers" in layer
        ? Math.max(this.request.scene.width, this.request.scene.height)
        : Math.max(layer.width, layer.height);
    const filter = svg(
      "filter",
      {
        id,
        filterUnits: "userSpaceOnUse",
        x: bounds.left - extent - padding,
        y: bounds.top - extent - padding,
        width: bounds.width + 2 * (extent + padding),
        height: bounds.height + 2 * (extent + padding),
      },
      [
        svg("feDropShadow", {
          dx,
          dy,
          stdDeviation: blur / 2,
          "flood-color": s.color,
          "flood-opacity": opacity,
        }),
      ],
    );
    this.defs.append(filter);
    return svg("g", { filter: urlRef(id) }, [content]);
  }
  async materialMaps(material: TextLayer["material"]) {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(material?.surface?.maps ?? {}).map(async ([slot, id]) => {
          const source = await this.request.assets.resolve(id);
          cancellation(this.request);
          return [slot, this.embed ? await dataUrl(source.url) : source.url];
        }),
      ),
    );
  }
  async materialStyle(
    layer: Pick<TextLayer, "material" | "width" | "height" | "rotation" | "inkTransform">,
    size: number,
  ) {
    const maps = await this.materialMaps(layer.material);
    return materialPaint(
      this.defs,
      this.id(),
      layer.material!,
      this.request.scene.lighting,
      size,
      layer.rotation ?? 0,
      layer,
      maps,
    );
  }
  async shape(layer: ShapeLayer) {
    const element = shapeElement(layer.shape, layer.width, layer.height, layer);
    if (layer.material) {
      const style = await this.materialStyle(
        layer,
        Math.max(12, Math.min(layer.width, layer.height)),
      );
      if (layer.shape === "line") {
        element.setAttribute("fill", "none");
        element.setAttribute("stroke", style.fill);
        element.setAttribute("stroke-width", String(layer.strokeWidth ?? 4));
        element.setAttribute("stroke-linecap", "round");
      } else {
        element.setAttribute("fill", style.fill);
        if (layer.stroke) {
          element.setAttribute("stroke", layer.stroke);
          element.setAttribute("stroke-width", String(layer.strokeWidth ?? 1));
        }
      }
      return svg("g", { filter: style.filter, opacity: style.opacity }, [element]);
    }
    if (layer.shape === "line") {
      element.setAttribute("fill", "none");
      element.setAttribute("stroke", layer.stroke ?? layer.fill ?? "#000");
      element.setAttribute("stroke-width", String(Math.max(0.1, layer.strokeWidth ?? 4)));
      element.setAttribute("stroke-linecap", "round");
      if (layer.strokeDash?.length)
        element.setAttribute("stroke-dasharray", layer.strokeDash.join(" "));
      return element;
    }
    if (layer.strokeDash?.length)
      element.setAttribute("stroke-dasharray", layer.strokeDash.join(" "));
    let fill = layer.fill ?? "#000";
    if (layer.gradient) {
      const id = this.id();
      const g = svg(
        "linearGradient",
        {
          id,
          gradientUnits: "userSpaceOnUse",
          x1: layer.gradient.from.x,
          y1: layer.gradient.from.y,
          x2: layer.gradient.to.x,
          y2: layer.gradient.to.y,
        },
        layer.gradient.stops.map((stop) =>
          svg("stop", { offset: stop.offset, "stop-color": stop.color }),
        ),
      );
      this.defs.append(g);
      fill = urlRef(id);
    }
    element.setAttribute("fill", fill);
    if (layer.stroke) {
      element.setAttribute("stroke", layer.stroke);
      element.setAttribute("stroke-width", String(layer.strokeWidth ?? 1));
      element.setAttribute("stroke-linejoin", "round");
    }
    return element;
  }
  textContent(layer: TextLayer, overrideFill?: string) {
    const group = svg("g", {
      "font-family": layer.fontFamily ?? "sans-serif",
      "font-style": layer.fontStyle ?? "normal",
      "font-weight": layer.fontWeight ?? "normal",
      fill: overrideFill ?? layer.fill ?? "#000",
      stroke: layer.stroke ?? "none",
      "stroke-width": layer.strokeWidth ?? 0,
      "stroke-linejoin": "round",
      "paint-order": "stroke fill",
      transform: layer.inkTransform ? `matrix(${layer.inkTransform.join(" ")})` : undefined,
      style:
        "white-space:pre;font-kerning:normal;font-variant-ligatures:normal;word-spacing:0;letter-spacing:0;text-transform:none",
    });
    if (layer.curve) {
      const layout = layoutCurve(layer);
      if (!layout.shaped) {
        for (const glyph of layout.glyphs)
          group.append(
            textNode(
              {
                x: 0,
                y: layout.baseline,
                transform: `translate(${glyph.x} ${glyph.y}) rotate(${(glyph.rotation * 180) / Math.PI})`,
                "font-size": layout.size,
                "font-weight": glyph.weight,
                fill: overrideFill ?? glyph.fill,
                "text-anchor": "middle",
              },
              glyph.glyph,
            ),
          );
        return group;
      }
      const { arc } = layout,
        point = (distance: number) => {
          const angle = arc.start + (arc.direction * distance) / arc.radius;
          return {
            x: arc.cx + arc.radius * Math.cos(angle),
            y: arc.cy + arc.radius * Math.sin(angle),
          };
        };
      const p = point(0),
        mid = point(arc.length / 2),
        q = point(arc.length),
        id = this.id();
      this.defs.append(
        svg("path", {
          id,
          d: `M${p.x} ${p.y} A${arc.radius} ${arc.radius} 0 0 ${arc.direction > 0 ? 1 : 0} ${mid.x} ${mid.y} A${arc.radius} ${arc.radius} 0 0 ${arc.direction > 0 ? 1 : 0} ${q.x} ${q.y}`,
        }),
      );
      const t = svg("text", {
        "font-size": layout.size,
        "letter-spacing": layout.spacing,
        direction: layout.direction,
        "text-anchor": layout.direction === "rtl" ? "end" : "start",
        dy: layout.baseline,
      });
      const path = svg("textPath", { href: hrefRef(id), startOffset: layout.offset });
      for (const run of layout.runs) {
        const node = svg("tspan", { fill: overrideFill ?? run.fill, "font-weight": run.weight });
        node.textContent = run.text;
        path.append(node);
      }
      t.append(path);
      group.append(t);
      return group;
    }
    const layout = layoutText(layer);
    const ctx = measureContext();
    for (const line of layout.lines) {
      if (!line.text) continue;
      const runs = positionRuns(
        ctx,
        layer,
        line.text,
        line.runs,
        line.x,
        layout.size,
        layout.spacing,
        layout.align,
        layout.direction,
      );
      for (const run of runs) {
        let fill = overrideFill ?? run.runs[0]?.fill ?? layer.fill ?? "#000";
        if (!overrideFill && run.runs.some((r) => r.fill !== fill)) {
          style(ctx, run.font, "left", layout.direction, layout.spacing);
          const paint = colorStops(
            ctx,
            run.runs,
            run.text,
            run.origin,
            layout.size,
            layout.direction,
          );
          if (paint) {
            const id = this.id();
            this.defs.append(
              svg(
                "linearGradient",
                { id, gradientUnits: "userSpaceOnUse", x1: paint.x1, x2: paint.x2, y1: 0, y2: 0 },
                paint.stops.map((stop) =>
                  svg("stop", { offset: stop.offset, "stop-color": stop.color }),
                ),
              ),
            );
            fill = urlRef(id);
          }
        }
        group.append(
          textNode(
            {
              x: run.origin,
              y: line.y,
              fill,
              "font-size": layout.size,
              "font-weight": run.weight,
              "letter-spacing": layout.spacing,
              "text-anchor": layout.direction === "rtl" ? "end" : "start",
              direction: layout.direction,
              "dominant-baseline": "alphabetic",
              textLength: run.advance > 0 ? run.advance : undefined,
              lengthAdjust: "spacingAndGlyphs",
            },
            run.text,
          ),
        );
      }
    }
    if (!layer.placement && (layer.wrap || layer.text.includes("\n"))) {
      const id = this.id();
      this.defs.append(
        svg("clipPath", { id, clipPathUnits: "userSpaceOnUse" }, [
          svg("rect", { width: layer.width, height: layer.height }),
        ]),
      );
      return svg("g", { "clip-path": urlRef(id) }, [group]);
    }
    return group;
  }
  private authoredNeon(layer: TextLayer): SVGGElement {
    const neon = layer.neon!,
      clock = this.request.time ?? 0,
      frame = neonFrame(neon, clock);
    const { mode, pulse, intensity, phase, colors } = frame,
      ink = textInkBounds(layer);
    const strokeWidth = Math.max(0.1, neon.width ?? 2),
      fillColor = neon.fillColor ?? layer.fill ?? "#fff6f8";
    const out = svg("g"),
      outline = svg("g");
    const speed = Math.max(0.01, neon.speed ?? 1);
    const anim = (
      target: SVGElement,
      attributeName: string,
      values: readonly (string | number)[],
      period: number,
    ) => {
      if (!this.live || values.length < 2 || !Number.isFinite(period) || period <= 0) return;
      target.append(
        svg("animate", {
          attributeName,
          values: values.join(";"),
          dur: period / speed + "ms",
          begin: -clock + "ms",
          repeatCount: "indefinite",
          calcMode: "linear",
        }),
      );
    };
    let gradient: string | undefined;
    if (mode === "flow") {
      const id = this.id(),
        track = neonGradientTrack(neon, layer.width, ink, phase),
        zero = neonGradientTrack(neon, layer.width, ink, 0),
        end = neonGradientTrack(neon, layer.width, ink, 1);
      const g = svg(
        "linearGradient",
        {
          id,
          gradientUnits: "userSpaceOnUse",
          x1: track.start,
          x2: track.start + track.period,
          y1: 0,
          y2: 0,
          spreadMethod: "repeat",
        },
        colors.map((color, i) =>
          svg("stop", { offset: i / Math.max(1, colors.length - 1), "stop-color": color }),
        ),
      );
      anim(g, "x1", [zero.start, end.start], neon.flowPeriod ?? 1800);
      anim(g, "x2", [zero.start + zero.period, end.start + end.period], neon.flowPeriod ?? 1800);
      if (this.retained)
        this.timeUpdates.push((time) => {
          const frame = neonFrame(neon, time),
            track = neonGradientTrack(neon, layer.width, ink, frame.phase);
          g.setAttribute("x1", String(track.start));
          g.setAttribute("x2", String(track.start + track.period));
        });
      this.defs.append(g);
      gradient = urlRef(id);
    }
    const movingColor = mode === "rgb" || (mode === "pulse" && !!neon.palette?.length);
    const stroke =
      mode === "flow" && neon.flowTarget !== "fill"
        ? gradient!
        : mode === "flow"
          ? (neon.strokeColor ?? neon.color)
          : frame.color;
    const strokeNode = () => {
      const node = this.textContent({ ...layer, fill: "none", stroke, strokeWidth }, "none");
      if (movingColor)
        anim(
          node.hasAttribute("stroke") ? node : (node.querySelector<SVGElement>("[stroke]") ?? node),
          "stroke",
          colors,
          neon.colorPeriod ?? 6000,
        );
      if (this.retained && movingColor)
        this.timeUpdates.push((time) => {
          const target = node.hasAttribute("stroke")
            ? node
            : (node.querySelector<SVGElement>("[stroke]") ?? node);
          target.setAttribute("stroke", neonFrame(neon, time).color);
        });
      return node;
    };
    const pulseValues = neon.pulseValues ?? [];
    const glowList =
      neon.glows ??
      [0.32, 0.65, 1].map((v) => ({ radius: Math.max(0, neon.glow ?? 18) * v, opacity: 1 }));
    if (stroke !== "none" && stroke !== "transparent") {
      for (const glow of glowList) {
        if (!(glow.radius > 0 && glow.opacity > 0)) continue;
        const id = this.id(),
          pad = glow.radius * 3 + strokeWidth / 2 + 4;
        const f = svg(
          "filter",
          {
            id,
            filterUnits: "userSpaceOnUse",
            x: ink.left - pad,
            y: ink.top - pad,
            width: Math.max(1, ink.right - ink.left + 2 * pad),
            height: Math.max(1, ink.bottom - ink.top + 2 * pad),
            "color-interpolation-filters": "sRGB",
          },
          [svg("feGaussianBlur", { stdDeviation: glow.radius })],
        );
        this.defs.append(f);
        const wrapper = svg(
          "g",
          { filter: urlRef(id), opacity: clamp(glow.opacity * intensity * pulse, 0, 1) },
          [strokeNode()],
        );
        anim(
          wrapper,
          "opacity",
          pulseValues.map((v) => clamp(v * glow.opacity * intensity, 0, 1)),
          neon.pulsePeriod ?? 4000,
        );
        if (this.retained)
          this.timeUpdates.push((time) => {
            const current = neonFrame(neon, time);
            wrapper.setAttribute(
              "opacity",
              String(clamp(glow.opacity * current.intensity * current.pulse, 0, 1)),
            );
          });
        outline.append(wrapper);
      }
      const node = svg("g", { opacity: neon.pulseTarget === "glow" ? 1 : pulse }, [strokeNode()]);
      if (neon.pulseTarget !== "glow") anim(node, "opacity", pulseValues, neon.pulsePeriod ?? 4000);
      if (this.retained && neon.pulseTarget !== "glow")
        this.timeUpdates.push((time) =>
          node.setAttribute("opacity", String(neonFrame(neon, time).pulse)),
        );
      outline.append(node);
    }
    if (neon.filterClip === "ink-double") {
      const id = this.id(),
        w = ink.right - ink.left,
        h = ink.bottom - ink.top;
      this.defs.append(
        svg("clipPath", { id, clipPathUnits: "userSpaceOnUse" }, [
          svg("rect", { x: ink.left - w / 2, y: ink.top - h / 2, width: w * 2, height: h * 2 }),
        ]),
      );
      outline.setAttribute("clip-path", urlRef(id));
    }
    out.append(outline);
    if (
      (fillColor !== "none" && fillColor !== "transparent") ||
      (mode === "flow" && neon.flowTarget === "fill")
    ) {
      const fill = mode === "flow" && neon.flowTarget === "fill" ? gradient! : fillColor;
      const node = svg("g", { opacity: neon.pulseTarget === "glow" ? 1 : pulse }, [
        this.textContent({ ...layer, stroke: undefined, strokeWidth: 0 }, fill),
      ]);
      if (neon.pulseTarget !== "glow") anim(node, "opacity", pulseValues, neon.pulsePeriod ?? 4000);
      if (this.retained && neon.pulseTarget !== "glow")
        this.timeUpdates.push((time) =>
          node.setAttribute("opacity", String(neonFrame(neon, time).pulse)),
        );
      out.append(node);
    }
    return out;
  }
  async text(layer: TextLayer) {
    const resolved = await this.fonts.resolve(layer, this.request);
    layer = resolved.layer;
    for (const face of resolved.faces) {
      const key = JSON.stringify([face.family, face.weight, face.style]);
      if (this.embeddedFonts.has(key)) continue;
      const url = this.embed ? await dataUrl(face.source.url) : face.source.url;
      const css = svg("style", {});
      css.textContent = fontFaceCss(face, url);
      this.defs.append(css);
      this.embeddedFonts.add(key);
    }
    await fontReady(layer);
    cancellation(this.request);
    if (layer.material) {
      const style =
        this.textMaterial?.paint ?? (await this.materialStyle(layer, layer.fontSize ?? 32));
      return svg("g", { filter: style.filter, opacity: style.opacity }, [
        this.textContent(layer, style.fill),
      ]);
    }
    if (layer.texture) {
      const id = this.id(),
        bounds = textInkBounds(layer);
      const rect =
        layer.texture.rect ??
        (layer.placement
          ? {
              left: bounds.left,
              top: bounds.top,
              width: bounds.right - bounds.left,
              height: bounds.bottom - bounds.top,
            }
          : { left: 0, top: 0, width: layer.width, height: layer.height });
      this.defs.append(
        svg(
          "mask",
          {
            id,
            maskUnits: "userSpaceOnUse",
            maskContentUnits: "userSpaceOnUse",
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
            "mask-type": "alpha",
          },
          [this.textContent({ ...layer, stroke: undefined, strokeWidth: undefined }, "white")],
        ),
      );
      const image = await this.image({
        assetId: layer.texture.assetId,
        width: rect.width,
        height: rect.height,
        fit: layer.texture.fit,
      });
      return svg("g", {}, [
        this.textContent({ ...layer, fill: "none" }, "none"),
        svg("g", { mask: urlRef(id) }, [
          svg("g", { transform: `translate(${rect.left} ${rect.top})` }, [image]),
        ]),
      ]);
    }
    if (layer.neon && isAuthoredNeon(layer.neon)) return this.authoredNeon(layer);
    if (layer.neon) {
      const neon = layer.neon,
        id = this.id(),
        frame = neonFrame(neon, this.request.time ?? 0);
      const { pulse, phase } = frame;
      let color = frame.color;
      const glow = Math.max(0, neon.glow ?? 18),
        stroke = Math.max(0.5, neon.width ?? 2);
      const pad = Math.ceil(glow * 3 + stroke / 2 + 4),
        period = layer.width + pad * 2;
      if (neon.mode === "flow") {
        const gradient = svg(
          "linearGradient",
          {
            id: id + "-flow",
            gradientUnits: "userSpaceOnUse",
            x1: -pad - phase * period,
            y1: 0,
            x2: -pad + (1 - phase) * period,
            y2: 0,
            spreadMethod: "repeat",
          },
          palette.map((rgb, i) =>
            svg("stop", {
              offset: i / (palette.length - 1),
              "stop-color": "rgb(" + rgb.join(",") + ")",
            }),
          ),
        );
        if (this.retained)
          this.timeUpdates.push((time) => {
            const { phase } = neonFrame(neon, time);
            gradient.setAttribute("x1", String(-pad - phase * period));
            gradient.setAttribute("x2", String(-pad + (1 - phase) * period));
          });
        this.defs.append(gradient);
        color = urlRef(gradient.id);
      }

      const filter = svg(
        "filter",
        {
          id,
          x: "-80%",
          y: "-100%",
          width: "260%",
          height: "300%",
          "color-interpolation-filters": "sRGB",
        },
        [
          svg("feGaussianBlur", { in: "SourceGraphic", stdDeviation: glow, result: "outer" }),
          svg("feGaussianBlur", {
            in: "SourceGraphic",
            stdDeviation: Math.max(1, glow * 0.38),
            result: "inner",
          }),
          svg("feMerge", {}, [
            svg("feMergeNode", { in: "outer" }),
            svg("feMergeNode", { in: "inner" }),
            svg("feMergeNode", { in: "SourceGraphic" }),
          ]),
        ],
      );
      this.defs.append(filter);
      const outline = { ...layer, fill: color, stroke: color, strokeWidth: stroke };
      const outlineNode = this.textContent(outline, color);
      const result = svg("g", { opacity: clamp((neon.intensity ?? 1) * pulse, 0, 1) }, [
        svg("g", { filter: urlRef(id) }, [outlineNode]),
        this.textContent({ ...layer, stroke: undefined, strokeWidth: 0 }, layer.fill ?? "#fff"),
      ]);
      if (this.retained && neon.mode !== "static") {
        const colored = [
          outlineNode,
          ...outlineNode.querySelectorAll<SVGElement>("[fill],[stroke]"),
        ].flatMap((node) =>
          ["fill", "stroke"]
            .filter((attr) => node.getAttribute(attr) === color)
            .map((attr) => ({ node, attr })),
        );
        this.timeUpdates.push((time) => {
          const frame = neonFrame(neon, time);
          result.setAttribute("opacity", String(clamp((neon.intensity ?? 1) * frame.pulse, 0, 1)));
          if (neon.mode !== "flow")
            for (const { node, attr } of colored) node.setAttribute(attr, frame.color);
        });
      }
      return result;
    }
    return this.textContent(layer);
  }
  async layer(layer: Layer): Promise<SVGElement | null> {
    cancellation(this.request);
    if (layer.visible === false) return null;
    let content: SVGElement;
    switch (layer.type) {
      case "shape":
        content = await this.shape(layer);
        break;
      case "image":
        content = await this.image(layer);
        if (layer.mask) content = await this.masked(content, layer, layer.mask);
        if (layer.material) {
          const style = await this.materialStyle(
            layer,
            Math.max(12, Math.min(layer.width, layer.height)),
          );
          const id = this.id();
          this.defs.append(
            svg(
              "mask",
              {
                id,
                maskUnits: "userSpaceOnUse",
                x: 0,
                y: 0,
                width: layer.width,
                height: layer.height,
                style: "mask-type:alpha",
              },
              [content],
            ),
          );
          content = svg("g", { filter: style.filter, opacity: style.opacity }, [
            svg("rect", {
              x: 0,
              y: 0,
              width: layer.width,
              height: layer.height,
              fill: style.fill,
              mask: urlRef(id),
            }),
          ]);
        }
        break;
      case "text":
        content = await this.text(layer);
        break;

      case "group": {
        const group = svg("g");
        for (const child of layer.layers) {
          const element = await this.layer(child);
          if (element) group.append(element);
        }
        content = layer.mask ? await this.masked(group, layer, layer.mask) : group;
        break;
      }
      default:
        throw Error("Unsupported layer");
    }
    if (layer.perspective)
      content = projectSvg(
        content,
        this.defs,
        this.id(),
        layer.width,
        layer.height,
        layer.perspective,
      );
    const placed = svg("g", { transform: `matrix(${layerAffine(layer).join(" ")})` }, [content]);
    return svg("g", { "data-layer-id": layer.id, opacity: layer.opacity ?? 1 }, [
      this.shadow(placed, layer),
    ]);
  }
  async build() {
    const scene = this.request.scene;
    validateScene(scene);
    if (scene.background)
      this.root.append(
        svg("rect", { width: scene.width, height: scene.height, fill: scene.background }),
      );
    for (const l of scene.layers) {
      const node = await this.layer(l);
      if (node) this.root.append(node);
    }
    cancellation(this.request);
    return this.root;
  }
}
type RetainedInput = {
  key: string;
  assets: RenderRequest["assets"];
  fonts: RenderRequest["fonts"];
  revision: unknown;
};
type RetainedSceneState = {
  background: SVGRectElement;
  layers: Map<string, RetainedSvgLayer<RetainedInput>>;
};
export class SvgRenderer implements Renderer {
  readonly id = "svg";
  private generation = new WeakMap<SVGSVGElement, number>();
  private retainedScenes = new WeakMap<SVGSVGElement, RetainedSceneState>();
  private disposed = false;
  private fonts = new BrowserFontResources();
  async render(target: RenderTarget, request: RenderRequest): Promise<void> {
    if (this.disposed) throw Error("Renderer disposed");
    if (!(target.surface instanceof SVGSVGElement))
      throw Error("SVG renderer requires SVGSVGElement");
    const surface = target.surface;
    this.releaseRetained(surface);
    const g = (this.generation.get(surface) ?? 0) + 1;
    this.generation.set(surface, g);
    const root = await new SvgDocumentBuilder(request, false, this.fonts).build();
    if (this.disposed || this.generation.get(surface) !== g || request.signal?.aborted) return;
    surface.setAttribute("viewBox", root.getAttribute("viewBox")!);
    surface.setAttribute("width", String(target.width));
    surface.setAttribute("height", String(target.height));
    surface.setAttribute("overflow", "hidden");
    surface.replaceChildren(...root.childNodes);
  }
  /** Only a single live text layer can borrow its own last committed paint.
   * Detached preparation must never move definitions from the visible tree.
   * Export, groups and other layers still build self-contained documents. */
  async prepareMaterialText(
    layer: TextLayer,
    request: RenderRequest,
    previous?: PreparedSvgContent,
  ): Promise<PreparedSvgContent> {
    if (this.disposed) throw Error("Renderer disposed");
    if (!layer.material || layer.visible === false) return { node: null };
    const builder = new SvgDocumentBuilder(request, false, this.fonts, true);
    const size = layer.fontSize ?? 32,
      angle = layer.rotation ?? 0;
    const procedural = ["brushed", "titanium", "holographic", "custom"].includes(
      layer.material.type,
    );
    const maps = await builder.materialMaps(layer.material);
    const key = JSON.stringify([
      layer.material,
      maps,
      request.scene.lighting,
      size,
      angle,
      ...(procedural ? [layer.width, layer.height, layer.inkTransform] : []),
    ]);
    let material = previous?.material;
    if (material?.key !== key) {
      const defs = svg("defs");
      const paint = materialPaint(
        defs,
        builder.id(),
        layer.material,
        request.scene.lighting,
        size,
        angle,
        layer,
        maps,
      );
      material = { key, defs, paint };
    }
    builder.textMaterial = material;
    const node = await builder.layer(layer);
    cancellation(request);
    return {
      material,
      node: node && svg("g", {}, [builder.defs, node]),
      retainText:
        !!node &&
        !builder.defs.childElementCount &&
        !node.querySelector("animate, animateTransform, animateMotion, set"),
    };
  }
  async prepareLayer(
    layer: Layer,
    request: RenderRequest,
    options: { embed?: boolean; live?: boolean } = {},
  ): Promise<SVGGElement> {
    if (this.disposed) throw Error("Renderer disposed");
    const builder = new SvgDocumentBuilder(
      request,
      options.embed ?? false,
      this.fonts,
      options.live ?? !options.embed,
    );
    const node = await builder.layer(layer);
    cancellation(request);
    return svg("g", {}, [builder.defs, ...(node ? [node] : [])]);
  }
  /** Interactive path: reuse top-level layer content/resources on translation,
   * and update native animation attributes at the requested explicit clock.
   * For mutable providers reusing an asset ID, supply a changed revision. The
   * ordinary render/capture entry points remain independent deterministic APIs. */
  async renderRetained(
    target: RenderTarget,
    request: RenderRequest,
    options: {
      revision?: unknown;
      viewport?: { board: HTMLElement; viewport: HTMLElement };
      compositedLayerIds?: ReadonlySet<string>;
    } = {},
  ): Promise<void> {
    if (this.disposed) throw Error("Renderer disposed");
    if (!(target.surface instanceof SVGSVGElement))
      throw Error("SVG renderer requires SVGSVGElement");
    cancellation(request);
    validateScene(request.scene);
    const surface = target.surface;
    let state = this.retainedScenes.get(surface);
    if (!state) {
      const background = svg("rect");
      state = { background, layers: new Map() };
      this.retainedScenes.set(surface, state);
      surface.replaceChildren(background);
    }
    const { scene } = request;
    const set = (node: Element, key: string, value: string) => {
      if (node.getAttribute(key) !== value) node.setAttribute(key, value);
    };
    if (options.viewport) {
      fitSvgViewport(
        surface,
        options.viewport.board,
        options.viewport.viewport,
        scene.width,
        scene.height,
      );
    } else {
      clearSvgViewport(surface);
      set(surface, "viewBox", `0 0 ${scene.width} ${scene.height}`);
      set(surface, "width", String(target.width));
      set(surface, "height", String(target.height));
      set(surface, "overflow", "hidden");
    }
    set(state.background, "width", String(scene.width));
    set(state.background, "height", String(scene.height));
    set(state.background, "fill", scene.background ?? "none");
    const present = new Set(scene.layers.map((layer) => layer.id));
    for (const [id, record] of state.layers)
      if (!present.has(id)) {
        record.dispose();
        record.host.remove();
        state.layers.delete(id);
      }
    let anchor: Element = state.background;
    const tasks: Promise<void>[] = [];
    for (const layer of scene.layers) {
      let record = state.layers.get(layer.id);
      if (!record) {
        record = new RetainedSvgLayer(svg("g", { "data-retained-svg-layer": layer.id }));
        state.layers.set(layer.id, record);
      }
      if (anchor.nextSibling !== record.host) surface.insertBefore(record.host, anchor.nextSibling);
      anchor = record.host;
      const local = { ...layer, x: 0, y: 0 };
      record.setPosition({ x: layer.x, y: layer.y }, options.compositedLayerIds?.has(layer.id));
      record.setTime(request.time ?? 0);
      const input = {
        key: JSON.stringify([local, scene.lighting]),
        assets: request.assets,
        fonts: request.fonts,
        revision: options.revision,
      };
      tasks.push(
        record.update(
          input,
          (a, b) =>
            a.key === b.key &&
            a.assets === b.assets &&
            a.fonts === b.fonts &&
            Object.is(a.revision, b.revision),
          async (signal) => {
            const localRequest = {
              ...request,
              signal: {
                get aborted() {
                  return signal.aborted || Boolean(request.signal?.aborted);
                },
              },
              scene: { ...scene, layers: [local] },
            };
            const builder = new SvgDocumentBuilder(localRequest, false, this.fonts, false, true);
            const node = await builder.layer(local);
            cancellation(localRequest);
            if (this.disposed) throw Error("Renderer disposed");
            const content = svg("g", {}, [builder.defs, ...(node ? [node] : [])]);
            return {
              node: content,
              updateTime: (time) => {
                for (const update of builder.timeUpdates) update(time);
              },
            };
          },
        ),
      );
    }
    await Promise.all(tasks);
  }
  releaseRetained(surface: SVGSVGElement) {
    const state = this.retainedScenes.get(surface);
    if (!state) return;
    for (const layer of state.layers.values()) layer.dispose();
    this.retainedScenes.delete(surface);
    clearSvgViewport(surface);
  }
  async captureSvg(request: RenderRequest): Promise<string> {
    if (this.disposed) throw Error("Renderer disposed");
    const root = await new SvgDocumentBuilder(request, true, this.fonts).build();
    return new XMLSerializer().serializeToString(root);
  }
  async capture(request: RenderRequest, options: CaptureOptions = {}): Promise<CaptureResult> {
    const source = await this.captureSvg({ ...request, time: options.time ?? request.time });
    const pixelRatio = options.pixelRatio ?? request.pixelRatio ?? 1;
    const width = Math.max(1, Math.round(request.scene.width * pixelRatio)),
      height = Math.max(1, Math.round(request.scene.height * pixelRatio));
    if (!Number.isFinite(width) || !Number.isFinite(height) || width * height > 40_000_000)
      throw Error("Capture resolution exceeds limit");
    const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
    try {
      const image = await loadImage(url);
      cancellation(request);
      // Raster export is an explicit capture operation, never the SVG renderer.
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("2D capture unavailable");
      ctx.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(Error("Capture failed"))),
          options.mime ?? "image/png",
          options.quality,
        ),
      );
      return { mime: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  dispose() {
    this.disposed = true;
    this.fonts.dispose();
  }
}
export const createSvgRenderer = () => new SvgRenderer();
