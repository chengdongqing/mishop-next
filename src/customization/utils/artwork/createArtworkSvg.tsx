import { createSvgRenderer } from "render-lattice/svg";
import {
  MishopAssetProvider,
  projectMishopLayer,
  toSceneLighting,
} from "@pod/rendering/mishop-adapter/scene";
import type { SceneDocument } from "render-lattice/core";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import filterLayers from "@pod/utils/artwork/filterLayers";
import { convertLayerAssets } from "./artwork-raster-assets";
import { cloneDeep } from "lodash";

interface Props {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  isApplyRenderToCanvas?: boolean;
  strictAssets?: boolean;
}

export default async function createArtworkSvg(props: Props) {
  const layers = cloneDeep(props.layers);
  // 将所有图片、字体等资源从远程地址转为base64形式的本地数据
  await Promise.all(
    filterLayers(layers, props.formGroups).map((layer) => {
      return convertLayerAssets(layer, props.strictAssets ?? false);
    }),
  );

  const selected = filterLayers(
    [...layers].sort((a, b) => a.index_layer - b.index_layer),
    props.formGroups,
  );
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(props.artwork.width));
  svg.setAttribute("height", String(props.artwork.high));
  svg.setAttribute("viewBox", `0 0 ${props.artwork.width} ${props.artwork.high}`);
  svg.setAttribute("id", "artwork_" + props.artwork.id);
  svg.setAttribute("class", "podSvg");
  const renderer = createSvgRenderer();
  const assets = new MishopAssetProvider();
  const light = props.artwork.plan_config?.materialLight;
  try {
    for (const layer of selected) {
      const group = document.createElementNS(svg.namespaceURI!, "g") as SVGGElement;
      group.setAttribute("data-layer", layer.id + "-" + layer.title);
      if (layer.tools.fontUrl && layer.tools.fontFamily)
        group.setAttribute("data-font-family", layer.tools.fontFamily);
      const projected = await projectMishopLayer(layer, assets, {
        layers,
        light,
        isApplyRenderToCanvas: props.isApplyRenderToCanvas,
      });
      if (projected.unsupported) throw Error(projected.unsupported);
      if (projected.layer) {
        const scene: SceneDocument = {
          width: props.artwork.width,
          height: props.artwork.high,
          lighting: toSceneLighting(light),
          layers: [projected.layer],
        };
        group.append(
          await renderer.prepareLayer(projected.layer, { scene, assets, time: 0 }, { embed: true }),
        );
      }
      svg.append(group);
    }
    // XMLSerializer escapes all authored text and layer metadata; the vector
    // is generated from neutral scene data, never arbitrary user markup.
    return new XMLSerializer().serializeToString(svg);
  } finally {
    renderer.dispose();
  }
}
