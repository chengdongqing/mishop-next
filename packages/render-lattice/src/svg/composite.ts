import type { Size } from "../core/types.js";
import { layerAffine } from "../core/affine.js";
import type { CompositeLayer } from "../canvas/composite.js";
import { imagePlacement } from "../canvas/image.js";
import { svg, textNode, urlRef } from "./dom.js";
import { projectSvg } from "./perspective.js";

export type SvgCompositeSource = {
  kind: "image" | "reference";
  /** An image URL or a fragment identifying an already-mounted SVG source. */
  href: string;
  width?: number;
  height?: number;
};
export interface SvgCompositeLayer extends Omit<CompositeLayer, "source" | "sourceSize"> {
  source?: SvgCompositeSource;
}
let nextInstance = 0;
// Composite commands contain only readonly scalar/array/plain object geometry
// and string image/reference sources. Compare without serializing large URLs.
function equalCommand(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const left=Object.keys(a),right=Object.keys(b);
  return left.length===right.length && left.every(k=>
    Object.prototype.hasOwnProperty.call(b,k) &&
    equalCommand((a as Record<string,unknown>)[k],(b as Record<string,unknown>)[k]));
}
function copyCommand<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyCommand) as T;
  if (value && typeof value==="object") return Object.fromEntries(
    Object.entries(value).map(([key,item])=>[key,copyCommand(item)])
  ) as T;
  return value;
}
/** Vector-only composition of live SVG references and image URLs. The host
 * owns source creation/approval and controls, not generic clip/fit/warp. */
export class SvgCompositePainter {
  private readonly prefix = "rl-vector-composite-" + nextInstance++;
  private sequence = 0;
  private readonly retained=new WeakMap<SVGSVGElement,{size:Size;layers:readonly SvgCompositeLayer[];first:ChildNode|null}>();
  /** Reuse native image/reference/clip/warp nodes when the local authored
   * command is unchanged. In particular a host CSS position transform alone
   * must not reload its live SVG source or recreate definitions. */
  drawRetained(root: SVGSVGElement, size: Size, layers: readonly SvgCompositeLayer[]): boolean {
    const current=this.retained.get(root);
    if(current && root.firstChild===current.first &&
      equalCommand(current.size,size) && equalCommand(current.layers,layers)) return false;
    this.draw(root,size,layers);
    this.retained.set(root,{size:copyCommand(size),layers:copyCommand(layers),first:root.firstChild});
    return true;
  }
  private id() {
    return this.prefix + "-" + this.sequence++;
  }

  draw(root: SVGSVGElement, size: Size, layers: readonly SvgCompositeLayer[]): void {
    if (
      !(size.width > 0 && size.height > 0) ||
      !Number.isFinite(size.width) ||
      !Number.isFinite(size.height)
    )
      throw Error("Invalid SVG composite dimensions");
    this.retained.delete(root);
    this.sequence = 0;
    const defs = svg("defs");
    const elements: SVGElement[] = [defs];
    for (const layer of layers) {
      if (layer.visible === false || layer.opacity === 0 || !(layer.width > 0 && layer.height > 0))
        continue;
      if (!layer.source && !layer.overlay) continue;
      const opacity = Math.max(0, Math.min(1, layer.opacity ?? 1));
      const frame = svg("g");
      if (layer.overlay?.fill)
        frame.append(
          svg("rect", { width: layer.width, height: layer.height, fill: layer.overlay.fill }),
        );
      if (layer.source) {
        const source = layer.source;
        const fit = layer.fit ?? "contain";
        const aspect =
          fit === "stretch" ? "none" : fit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
        if (source.kind === "reference" && !source.href.startsWith("#"))
          throw Error("SVG live reference requires a fragment");
        const tag = source.kind === "reference" ? "use" : "image";
        if (layer.crop || (source.width && source.height)) {
          if (!(source.width && source.height))
            throw Error("SVG crop requires intrinsic source dimensions");
          const { source: s, destination: d } = imagePlacement(
            { width: source.width, height: source.height },
            layer,
            fit,
            layer.crop,
          );
          const local = svg(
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
              svg(tag, {
                href: source.href,
                width: source.width,
                height: source.height,
                preserveAspectRatio: "none",
              }),
            ],
          );
          frame.append(local);
        } else {
          frame.append(
            svg(tag, {
              href: source.href,
              width: layer.width,
              height: layer.height,
              preserveAspectRatio: aspect,
            }),
          );
        }
      }
      const label = layer.overlay?.label;
      if (label)
        frame.append(
          textNode(
            {
              x: layer.width / 2,
              y: layer.height / 2,
              fill: label.color ?? "white",
              "font-size": label.fontSize,
              "font-family": label.fontFamily ?? "sans-serif",
              "font-weight": label.fontWeight ?? 500,
              "text-anchor": "middle",
              "dominant-baseline": "central",
            },
            label.text,
          ),
        );
      // The layer rectangle always bounds image content; mask in unwarped
      // layer-local coordinates before the vector perspective transforms it.
      const boundaryId = this.id();
      defs.append(
        svg("clipPath", { id: boundaryId, clipPathUnits: "userSpaceOnUse" }, [
          svg("rect", { width: layer.width, height: layer.height }),
        ]),
      );
      let content: SVGElement = svg("g", { "clip-path": urlRef(boundaryId) }, [frame]);
      if (layer.mask) {
        const maskId = this.id(),
          mask = layer.mask;
        defs.append(
          svg("clipPath", { id: maskId, clipPathUnits: "userSpaceOnUse" }, [
            svg("rect", { x: mask.left, y: mask.top, width: mask.width, height: mask.height }),
          ]),
        );
        content = svg("g", { "clip-path": urlRef(maskId) }, [content]);
      }
      if (layer.perspective)
        content = projectSvg(
          content,
          defs,
          this.id(),
          layer.width,
          layer.height,
          layer.perspective,
        );
      const affine = layerAffine({ ...layer, id: "svg-composite" });
      elements.push(
        svg(
          "g",
          {
            transform: `matrix(${affine.join(" ")})`,
            opacity,
          },
          [content],
        ),
      );
    }
    root.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
    root.setAttribute("preserveAspectRatio", "none");
    root.replaceChildren(...elements);
  }
  clear(root: SVGSVGElement): void {
    this.retained.delete(root);
    root.replaceChildren();
  }
}
