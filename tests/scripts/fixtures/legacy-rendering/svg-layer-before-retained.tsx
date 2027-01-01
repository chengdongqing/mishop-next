/** Test-only baseline: original host from before retained SVG dragging.
 * Keep its layer/options effect dependency and full subtree replacement, to
 * measure the exact previous behavior with the same fixture and pointer input. */
import React, { useLayoutEffect, useRef, useState } from "react";
import { createSvgRenderer } from "render-lattice/svg";
import type { SceneDocument } from "render-lattice/core";
import type { IArtworkLayer } from "@pod/types/artwork";
import {
  MishopAssetProvider,
  projectMishopLayer,
  toSceneLighting,
  type MishopProjectionOptions,
} from "@pod/rendering/mishop-adapter/scene";
export { NeutralSvgLayer } from "../../../../src/customization/rendering/mishop-adapter/svg-layer";
export function MishopSvgLayer({
  layer,
  options,
  builtin = false,
}: {
  layer: IArtworkLayer;
  options?: MishopProjectionOptions;
  builtin?: boolean;
}) {
  const target = useRef<SVGGElement>(null);
  const rendererRef = useRef<ReturnType<typeof createSvgRenderer> | null>(null);
  const [failure, setFailure] = useState(false);
  useLayoutEffect(() => {
    const renderer = createSvgRenderer();
    rendererRef.current = renderer;
    return () => {
      rendererRef.current = null;
      renderer.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const controller = new AbortController();
    setFailure(false);
    void (async () => {
      const assets = new MishopAssetProvider(options?.loadImage);
      const projected = await projectMishopLayer(layer, assets, options);
      if (projected.unsupported) throw Error(projected.unsupported);
      if (controller.signal.aborted || !target.current) return;
      if (!projected.layer) {
        target.current.replaceChildren();
        return;
      }
      const scene: SceneDocument = {
        width: Math.max(1, projected.layer.width),
        height: Math.max(1, projected.layer.height),
        lighting: toSceneLighting(options?.light),
        layers: [projected.layer],
      };
      const rendered = await renderer.prepareLayer(
        projected.layer,
        { scene, assets, signal: controller.signal, time: 0 },
        { embed: builtin },
      );
      if (!controller.signal.aborted && target.current) target.current.replaceChildren(rendered);
    })().catch((error) => {
      if (controller.signal.aborted) return;
      console.warn("RenderLattice SVG layer unavailable", error);
      target.current?.replaceChildren();
      setFailure(true);
    });
    return () => controller.abort();
  }, [layer, options, builtin]);
  return (
    <g
      ref={target}
      data-renderlattice-layer={layer.id}
      data-renderlattice-error={failure || undefined}
      pointerEvents="none"
    />
  );
}
