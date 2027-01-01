// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import type { IArtworkLayer } from "@pod/types/artwork";
import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { getUploadReposition, uploadRepositionToWorld } from "@pod/utils/artwork/imageLayerUtils";
import { describeNativeImage } from "@pod/components/ArtworkCanvas/native-image-paint";
import { SharedImageLayer } from "../../../../../tests/scripts/fixtures/legacy-rendering/SharedImageLayer";
import { ImageLayer } from "../../../../../tests/scripts/fixtures/legacy-rendering/ImageLayer";

it("SVG and Canvas use the same source-local crop when the shared photo rotates", () => {
  const base = {
    id: 1,
    layer_id: 1,
    title: "source",
    type: LayerType.IMAGE,
    index_layer: 1,
    index_preview: 1,
    pid: 0,
    visible: true,
    selectable: true,
    url: "/photo.png",
    __image_updated: true,
  };
  const a: IArtworkLayer = {
    ...base,
    tools: { left: 12, top: 140, width: 80, height: 60, angle: 90 },
    property: {
      individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
      imageUpload: { type: 3 },
    },
  };
  const moved = uploadRepositionToWorld(a.tools, {
    left: -30,
    top: -20,
    width: 120,
    height: 90,
    angle: 37,
  });
  Object.assign(a.tools, {
    __left: moved.left,
    __top: moved.top,
    __width: moved.width,
    __height: moved.height,
    __angle: moved.angle,
  });
  const b: IArtworkLayer = {
    ...base,
    id: 2,
    layer_id: 2,
    title: "shared",
    tools: {
      left: 240,
      top: 60,
      width: 160,
      height: 120,
      angle: -42,
      __left: 999,
      __top: 999,
      __width: 999,
      __height: 999,
      __angle: 99,
    },
    property: {
      individuation_image: { option: ImageLayerOption.SHARE_LAYER },
      anotherLayer: { layer: 1 },
    },
  };
  const layers = [a, b];
  for (const layer of layers) {
    const markup = renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg">
        <ArtworkMockupProvider layers={layers} builtin={false}>
          {layer.id === 1 ? <ImageLayer layer={layer} /> : <SharedImageLayer layer={layer} />}
        </ArtworkMockupProvider>
      </svg>,
    );
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    const image = doc.querySelector("g[mask] > g > image")!;
    const crop = getUploadReposition(layer, a)!;
    const scene = describeNativeImage(layer, { layers })!;
    expect(scene.contentRect).toEqual(crop);
    expect(image.parentElement?.getAttribute("transform")).toBe(
      `translate(${crop.left} ${crop.top}) rotate(${crop.angle})`,
    );
    expect(Number(image.getAttribute("width"))).toBe(crop.width);
    expect(Number(image.getAttribute("height"))).toBe(crop.height);
    expect(image.parentElement?.parentElement?.getAttribute("transform")).toContain(
      `rotate(${layer.tools.angle})`,
    );
  }
});
