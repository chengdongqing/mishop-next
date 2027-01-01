/** Actual pre-extraction React/SVG text painter used as a migration reference.
 * Image and other layers use the retained visual host; the wallet's filtered
 * text is the sole differing render path in this benchmark. */
import React from "react";
import {
  MishopSvgLayer as Current,
  NeutralSvgLayer,
} from "../../../../src/customization/rendering/mishop-adapter/svg-layer";
import OldEditorText from "./editor-text-layer";
import { TextLayer as OldPreviewText } from "./TextLayer";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { MishopProjectionOptions } from "@pod/rendering/mishop-adapter/scene";
export { NeutralSvgLayer };
export function MishopSvgLayer({
  layer,
  options,
  builtin = false,
}: {
  layer: IArtworkLayer;
  options?: MishopProjectionOptions;
  builtin?: boolean;
}) {
  // Wallet backgrounds use the original pre-extraction direct SVG image
  // markup (the plain, unmasked editor/preview branch in the archived source).
  if (layer.type === "image" && layer.url) {
    const box = options?.cachedRect ?? layer.tools,
      zoom = options?.zoom ?? 1;
    const width = box.width * zoom,
      height = box.height * zoom,
      x = box.left * zoom,
      y = box.top * zoom;
    return (
      <g
        data-renderlattice-layer={layer.id}
        data-renderlattice-ready
        pointerEvents="none"
        opacity={layer.tools.opacity}
      >
        <g
          transform={`translate(${x} ${y}) translate(${width / 2} ${height / 2}) rotate(${box.angle}) scale(${layer.tools.flipX ? -1 : 1} ${layer.tools.flipY ? -1 : 1}) translate(${-width / 2} ${-height / 2})`}
        >
          <image href={layer.url} width={width} height={height} preserveAspectRatio="none" />
        </g>
      </g>
    );
  }
  if (layer.type !== "text" && layer.type !== "paragraph")
    return <Current layer={layer} options={options} builtin={builtin} />;
  return (
    <g data-renderlattice-layer={layer.id} data-renderlattice-ready pointerEvents="none">
      {options?.editor ? (
        <OldEditorText
          layer={layer}
          cachedRect={options.cachedRect ?? null}
          zoom={options.zoom ?? 1}
          isActive={!!options.isActive}
          onClick={() => {}}
        />
      ) : (
        <OldPreviewText layer={layer} />
      )}
    </g>
  );
}
