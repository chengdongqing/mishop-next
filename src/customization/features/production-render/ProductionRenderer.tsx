"use client";
import { useEffect, useRef, useState } from "react";
import createArtworkSvg from "@pod/utils/artwork/createArtworkSvg";
import { FontType } from "@pod/enums/layer";
import { getText, getLetterSpacing } from "@pod/utils/artwork/textLayerUtils";
import { measureText } from "@pod/utils/text";
import { fitWrappedText } from "@pod/utils/artwork/text-resize-layout";
import type { PrintPlan } from "@pod/server/production/plan";

declare global {
  interface Window {
    renderPodPrintRegion?: (
      id: number,
    ) => Promise<{ dataUrl: string; widthPx: number; heightPx: number }>;
  }
}
/** Operator-only worker page. Uses the existing native ArtworkMockup SVG, never a preview screenshot. */
export default function ProductionRenderer({ plan }: { plan: PrintPlan }) {
  "use no memo";
  const root = useRef<HTMLDivElement>(null);
  const [prepared, setPrepared] = useState<{
    source: PrintPlan;
    plan: PrintPlan;
    sources: Record<number, string>;
  } | null>(null);
  const [preparationError, setPreparationError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const faces: FontFace[] = [];
    setPreparationError(null);
    setPrepared(null);
    void (async () => {
      const clone = structuredClone(plan);
      const fonts = new Map<string, string>();
      for (const region of clone.regions)
        for (const layer of region.layers) {
          if (layer.type !== "text" && layer.type !== "paragraph") continue;
          const { fontFamily, fontUrl } = layer.tools;
          if (layer.tools.fontType === FontType.SYSTEM_FONT && !fontUrl) continue;
          if (!fontFamily || !fontUrl?.startsWith("data:font/"))
            throw Error("embedded approved font missing");
          const existing = fonts.get(fontFamily);
          if (existing && existing !== fontUrl)
            throw Error("embedded font conflict across regions");
          if (!existing) {
            const face = new FontFace(fontFamily, `url("${fontUrl}")`);
            await face.load();
            if (cancelled) return;
            document.fonts.add(face);
            faces.push(face);
            fonts.set(fontFamily, fontUrl);
          }
        }
      await document.fonts.ready;
      if (cancelled) return;
      // The buyer editor measures the final text at the authored font size,
      // then scales down only when the configured fixed width is exceeded.
      for (const region of clone.regions) {
        for (const layer of region.layers) {
          const base = layer.property.base_text,
            tools = layer.tools;
          if (layer.type !== "text" || !base?.scaleOn || !base.fixedWidth) continue;
          const { width } = measureText(
            getText(layer),
            tools.fontSize!,
            tools.fontFamily || "Arial",
            {
              letterSpacing: getLetterSpacing(tools),
            },
          );
          tools.__width = width;
          tools.__fontSize =
            width > base.fixedWidth ? (tools.fontSize! * base.fixedWidth) / width : tools.fontSize;
        }
      }
      if (clone.renderProfile === "native-static-experimental-v1") {
        for (const region of clone.regions)
          for (const layer of region.layers) {
            if (layer.type === "paragraph" && layer.tools.__fontSize === undefined) {
              // Match buyer's actual wrapped fit using the approved font and
              // authored maximum, only after the font is really loaded.
              layer.tools.__fontSize = fitWrappedText(layer, layer.tools, layer.tools.fontSize!);
              if (!layer.tools.__fontSize) throw Error("paragraph cannot fit approved box");
            }
          }
      }
      const sources: Record<number, string> = {};
      for (const region of clone.regions)
        sources[region.printAreaId] = await createArtworkSvg({
          artwork: region.artwork,
          layers: region.layers,
          formGroups: [],
          isApplyRenderToCanvas: true,
          strictAssets: true,
        });
      if (!cancelled) setPrepared({ source: plan, plan: clone, sources });
    })().catch(() => {
      if (!cancelled) setPreparationError("approved print font or paragraph layout failed");
    });
    return () => {
      cancelled = true;
      for (const face of faces) document.fonts.delete(face);
    };
  }, [plan]);
  const renderPlan = prepared?.source === plan ? prepared.plan : null;
  useEffect(() => {
    if (preparationError) {
      window.renderPodPrintRegion = async () => {
        throw Error(preparationError);
      };
      return () => {
        delete window.renderPodPrintRegion;
      };
    }
    if (!renderPlan) return;
    window.renderPodPrintRegion = async (id) => {
      const region = renderPlan.regions.find((r) => r.printAreaId === id),
        wrapper = root.current?.querySelector<HTMLElement>(`[data-print-area="${id}"]`),
        svg = wrapper?.querySelector("svg");
      if (!region || !svg) throw Error("native artwork not ready");
      // The complete approved font set was decoded before SVG was mounted.
      const rendered = [...svg.querySelectorAll("[data-layer]")].map((x) =>
        x.getAttribute("data-layer"),
      );
      if (
        rendered.length !== region.layers.length ||
        region.layers.some((l) => !rendered.includes(`${l.id}-${l.title}`))
      )
        throw Error("native rendered layer membership differs from approved selection");
      for (const image of svg.querySelectorAll("image")) {
        const href =
          image.getAttribute("href") ||
          image.getAttributeNS("http://www.w3.org/1999/xlink", "href") ||
          "";
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(href))
          throw Error("nonembedded printable image");
        const check = new Image();
        check.src = href;
        await check.decode();
      }
      for (const layer of region.layers.filter(
        (l) => l.type === "text" || l.type === "paragraph",
      )) {
        const group = [...svg.querySelectorAll("[data-layer]")].find(
          (g) => g.getAttribute("data-layer") === `${layer.id}-${layer.title}`,
        );
        const texts = Array.from(group?.querySelectorAll("text") ?? []);
        if (!texts.length) throw Error("native text missing");
        if (renderPlan.renderProfile === "native-static-experimental-v1") {
          const inverse = svg.getScreenCTM()?.inverse();
          if (!inverse) throw Error("native SVG transform unavailable");
          for (const text of texts) {
            const matrix = text.getScreenCTM();
            if (!matrix) throw Error("native text transform unavailable");
            const logical = inverse.multiply(matrix),
              bbox = text.getBBox();
            const stroke =
              text.getAttribute("stroke") && text.getAttribute("stroke") !== "none"
                ? Number(text.getAttribute("stroke-width") || 0) / 2
                : 0;
            const points = [bbox.x - stroke, bbox.x + bbox.width + stroke].flatMap((x) =>
              [bbox.y - stroke, bbox.y + bbox.height + stroke].map((y) =>
                new DOMPoint(x, y).matrixTransform(logical),
              ),
            );
            if (
              points.some(
                (p) =>
                  !Number.isFinite(p.x) ||
                  !Number.isFinite(p.y) ||
                  p.x < -0.5 ||
                  p.y < -0.5 ||
                  p.x > region.artwork.width + 0.5 ||
                  p.y > region.artwork.high + 0.5,
              )
            )
              throw Error("native text ink exceeds approved print region");
          }
        } else {
          const bbox = texts[0].getBBox();
          const width = layer.property.base_text?.scaleOn
            ? (layer.property.base_text.fixedWidth ?? layer.tools.width)
            : layer.tools.width;
          if (bbox.width > width + 0.5 || bbox.height > layer.tools.height + 0.5)
            throw Error("text exceeds approved layer bounds");
        }
      }
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", String(region.widthPx));
      clone.setAttribute("height", String(region.heightPx));
      clone.removeAttribute("class");
      clone.removeAttribute("style");
      if (clone.querySelector("script,foreignObject")) throw Error("unverified native element");
      const blob = new Blob([new XMLSerializer().serializeToString(clone)], {
          type: "image/svg+xml",
        }),
        url = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.naturalWidth !== region.widthPx || image.naturalHeight !== region.heightPx)
          throw Error("native vector raster dimensions mismatch");
        const canvas = document.createElement("canvas");
        canvas.width = region.widthPx;
        canvas.height = region.heightPx;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error("canvas unavailable");
        ctx.drawImage(image, 0, 0, region.widthPx, region.heightPx);
        const dataUrl = canvas.toDataURL("image/png");
        canvas.width = 0;
        canvas.height = 0;
        if (!dataUrl.startsWith("data:image/png;base64,")) throw Error("PNG export failed");
        return { dataUrl, widthPx: region.widthPx, heightPx: region.heightPx };
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    return () => {
      delete window.renderPodPrintRegion;
    };
  }, [renderPlan, preparationError]);
  return (
    <div ref={root}>
      {renderPlan?.regions.map((region) => (
        <div
          key={region.printAreaId}
          data-print-area={region.printAreaId}
          dangerouslySetInnerHTML={{ __html: prepared?.sources[region.printAreaId] ?? "" }}
        />
      ))}
    </div>
  );
}
