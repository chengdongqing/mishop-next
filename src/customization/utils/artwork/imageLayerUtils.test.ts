import { describe, expect, it } from "vite-plus/test";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import type { IArtworkLayer } from "@pod/types/artwork";
import { calculateRect, getUploadReposition, uploadRepositionToWorld } from "./imageLayerUtils";
import { describeNativeImage } from "@pod/components/ArtworkCanvas/native-image-paint";
import { handleSharedUploadReposition } from "@pod/components/ImageUpload/components/RepositionModal/handleSharedUploadReposition";

function photo(id: number, tools: IArtworkLayer["tools"], shared?: number): IArtworkLayer {
  return {
    id,
    layer_id: id,
    title: String(id),
    index_layer: id,
    index_preview: id,
    pid: 0,
    visible: true,
    selectable: true,
    type: LayerType.IMAGE,
    url: "/photo.png",
    __image_updated: true,
    tools,
    property: shared
      ? {
          individuation_image: { option: ImageLayerOption.SHARE_LAYER },
          anotherLayer: { layer: shared },
        }
      : {
          individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
          imageUpload: { type: 3 },
        },
  };
}

function source(angle: number) {
  const frame = { left: 340, top: 120, width: 100, height: 80, angle };
  const local = { left: -35, top: -22, width: 160, height: 120, angle: 37 };
  const world = uploadRepositionToWorld(frame, local);
  return photo(1, {
    ...frame,
    __left: world.left,
    __top: world.top,
    __width: world.width,
    __height: world.height,
    __angle: world.angle,
  });
}

describe("shared uploaded photo positioning", () => {
  it.each([0, 30, 90, 180, -45])(
    "copies the local crop independent of source rotation %s",
    (angle) => {
      const a = source(angle);
      const b = photo(
        2,
        {
          left: 12,
          top: 560,
          width: 200,
          height: 160,
          angle: -62,
          __left: 999,
          __top: 999,
          __angle: 99,
          __width: 500,
          __height: 500,
        },
        1,
      );
      const crop = getUploadReposition(b, a)!;
      expect(crop.left).toBeCloseTo(-70);
      expect(crop.top).toBeCloseTo(-44);
      expect(crop.width).toBeCloseTo(320);
      expect(crop.height).toBeCloseTo(240);
      expect(crop.angle).toBeCloseTo(37);
      const scene = describeNativeImage(b, { layers: [a, b] })!;
      expect(scene.rect).toMatchObject({ left: 12, top: 560, width: 200, height: 160, angle: -62 });
      expect(scene.contentRect).toEqual(crop);
      expect(scene.items[0]).toMatchObject({ width: 320, height: 240 });
      expect(scene.mask).toMatchObject({ width: 200, height: 160 });
      handleSharedUploadReposition(b, a);
      const saved = getUploadReposition(b)!;
      expect(saved.left).toBeCloseTo(crop.left);
      expect(saved.top).toBeCloseTo(crop.top);
      expect(saved.angle).toBeCloseTo(crop.angle);
    },
  );

  it("preserves aspect ratio and centered cover zoom for a different target frame", () => {
    const a = source(70);
    const b = photo(2, { left: 0, top: 0, width: 100, height: 200, angle: 110 }, 1);
    const crop = getUploadReposition(b, a)!;
    expect(crop.width / crop.height).toBeCloseTo(160 / 120);
    expect(crop.angle).toBeCloseTo(37);
    expect(crop.height).toBeCloseTo(300);
    expect(calculateRect(b, [a, b])).toMatchObject({ width: 100, height: 200, angle: 110 });
    a.tools.__width = undefined;
    expect(getUploadReposition(b, a)).toBeUndefined();
    handleSharedUploadReposition(b, a);
    expect(b.tools.__left).toBeUndefined();
  });
});
