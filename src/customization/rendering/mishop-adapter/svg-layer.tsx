"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createSvgRenderer, RetainedSvgLayer } from "render-lattice/svg";
import type { Layer, SceneDocument } from "render-lattice/core";
import type { IArtworkLayer } from "@pod/types/artwork";
import {
  MishopAssetProvider,
  projectMishopLayer,
  toSceneLighting,
  type MishopProjectionOptions,
} from "./scene";

/** The authored editor anchor moves independently of all local art. In
 * particular, a translation never changes gradients, masks, filter geometry,
 * text layout, image/font resources or SMIL animation phase. Normalize only
 * editor position; buyer preview crop coordinates have different semantics. */
function localProjection(layer: IArtworkLayer, options?: MishopProjectionOptions) {
  if (!options?.editor) return { layer, options };
  const zoom = options.zoom ?? 1;
  if (
    ![
      (options.cachedRect?.left ?? layer.tools.left) * zoom,
      (options.cachedRect?.top ?? layer.tools.top) * zoom,
    ].every(Number.isFinite)
  )
    return { layer, options };
  const { cachedRect, ...rest } = options;
  const { tools } = layer;
  return {
    layer: { ...layer, tools: { ...tools, left: 0, top: 0 } },
    options: {
      ...rest,
      editor: true,
      // Identical effective geometry after selecting an unselected layer;
      // null vs cached rectangle alone must not invalidate its visual tree.
      cachedRect: {
        left: 0,
        top: 0,
        width: cachedRect?.width ?? tools.width,
        height: cachedRect?.height ?? tools.height,
        angle: cachedRect?.angle ?? tools.angle,
      },
    },
  };
}
type Projection = ReturnType<typeof localProjection>;
function shallowEqual<T extends object>(
  a: T | undefined | null,
  b: T | undefined | null,
  skip: readonly string[] = [],
) {
  if (a === b) return true;
  if (!a || !b) return false;
  const left = Object.keys(a).filter((k) => !skip.includes(k)),
    right = Object.keys(b).filter((k) => !skip.includes(k));
  return (
    left.length === right.length &&
    left.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(b, key) &&
        Object.is(a[key as keyof T], b[key as keyof T]),
    )
  );
}
function sameProjection(a: Projection, b: Projection) {
  return (
    shallowEqual(a.layer, b.layer, ["tools"]) &&
    shallowEqual(a.layer.tools, b.layer.tools) &&
    shallowEqual(a.options, b.options, ["cachedRect", "isActive"]) &&
    shallowEqual(a.options?.cachedRect, b.options?.cachedRect)
  );
}

/** Each visual layer owns a retained SVG subtree. React continues to update
 * selection/controls normally, but the same prepared layer and resource IDs
 * remain attached during position-only edits. */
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
  type Input = { input: Projection; builtin: boolean };
  const retainedRef = useRef<RetainedSvgLayer<Input> | null>(null);
  const zoom = options?.zoom ?? 1;
  const left = (options?.cachedRect?.left ?? layer.tools.left) * zoom;
  const top = (options?.cachedRect?.top ?? layer.tools.top) * zoom;
  useLayoutEffect(() => {
    if (!target.current) return;
    const renderer = createSvgRenderer(),
      retained = new RetainedSvgLayer<Input>(target.current);
    rendererRef.current = renderer;
    retainedRef.current = retained;
    return () => {
      retained.dispose();
      renderer.dispose();
      rendererRef.current = null;
      retainedRef.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const renderer = rendererRef.current,
      retained = retainedRef.current;
    if (!renderer || !retained) return;
    retained.setPosition(
      options?.editor && Number.isFinite(left) && Number.isFinite(top) ? { x: left, y: top } : null,
      Boolean(options?.editor && options.isActive),
    );
    const input = localProjection(layer, options),
      snapshot = { input, builtin };
    const same = (a: Input, b: Input) =>
      a.builtin === b.builtin && sameProjection(a.input, b.input);
    if (retained.matches(snapshot, same)) return;
    const host = target.current;
    if (!host) return;
    // Update readiness flags on the retained host itself, without another
    // React render. The already-painted live text remains visible while its
    // latest content is prepared.
    const keepFrame =
      !builtin &&
      !options?.editor &&
      (layer.type === "text" || layer.type === "paragraph") &&
      host.hasAttribute("data-renderlattice-ready");
    host.removeAttribute("data-renderlattice-error");
    if (!keepFrame) host.removeAttribute("data-renderlattice-ready");
    void retained
      .update(snapshot, same, async (signal, previous) => {
        const assets = new MishopAssetProvider(input.options?.loadImage);
        const projected = await projectMishopLayer(input.layer, assets, input.options);
        if (projected.unsupported) throw Error(projected.unsupported);
        if (!projected.layer) return { node: null };
        const scene: SceneDocument = {
          width: Math.max(1, projected.layer.width),
          height: Math.max(1, projected.layer.height),
          lighting: toSceneLighting(input.options?.light),
          layers: [projected.layer],
        };
        const request = { scene, assets, signal, time: 0 };
        if (
          !builtin &&
          !options?.editor &&
          projected.layer.type === "text" &&
          projected.layer.material
        )
          return renderer.prepareMaterialText(projected.layer, request, previous);
        const node = await renderer.prepareLayer(projected.layer, request, { embed: builtin });
        return {
          node,
          retainText:
            !builtin &&
            !options?.editor &&
            projected.layer.type === "text" &&
            !node.querySelector("defs > *, animate, animateTransform, animateMotion, set"),
        };
      })
      .then(() => {
        if (
          retainedRef.current === retained &&
          retained.matches(snapshot, same) &&
          !host.hasAttribute("data-renderlattice-ready")
        )
          host.setAttribute("data-renderlattice-ready", "true");
      })
      .catch((error) => {
        if (retainedRef.current !== retained) return;
        console.warn("RenderLattice SVG layer unavailable", error);
        retained.clear();
        host.removeAttribute("data-renderlattice-ready");
        host.setAttribute("data-renderlattice-error", "true");
      });
  }, [layer, options, builtin, left, top]);
  return <g ref={target} data-renderlattice-layer={layer.id} pointerEvents="none" />;
}

/** Render library-native auxiliary visuals such as material chips and the
 * in-place crop image, without manufacturing saved business layer data. */
export function NeutralSvgLayer({
  layer,
  assets,
  lighting,
}: {
  layer: Layer;
  assets?: MishopAssetProvider;
  lighting?: SceneDocument["lighting"];
}) {
  const host = useRef<SVGGElement>(null);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(false);
  useLayoutEffect(() => {
    setReady(false);
    setFailure(false);
    const renderer = createSvgRenderer(),
      abort = new AbortController();
    const scene: SceneDocument = {
      width: Math.max(1, layer.width),
      height: Math.max(1, layer.height),
      lighting,
      layers: [layer],
    };
    void renderer
      .prepareLayer(layer, {
        scene,
        assets: assets ?? new MishopAssetProvider(),
        signal: abort.signal,
      })
      .then((node) => {
        if (!abort.signal.aborted) {
          host.current?.replaceChildren(node);
          setReady(true);
        }
      })
      .catch((error) => {
        if (!abort.signal.aborted) {
          console.warn("RenderLattice auxiliary SVG failed", error);
          setFailure(true);
        }
      });
    return () => {
      abort.abort();
      renderer.dispose();
    };
  }, [layer, assets, lighting]);
  return (
    <g
      ref={host}
      pointerEvents="none"
      data-renderlattice-auxiliary=""
      data-renderlattice-ready={ready || undefined}
      data-renderlattice-error={failure || undefined}
    />
  );
}
