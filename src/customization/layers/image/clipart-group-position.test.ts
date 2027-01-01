import { it, expect } from "vite-plus/test";
import { ImageLayerForm } from "./ImageLayerForm";
import { LayerType, ImageLayerOption } from "@pod/enums/layer";
import { ResourceCategory, ResourceDisplayType, ResourceType } from "@pod/enums/resource";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import type { IResource, IResourceCategory } from "@pod/types/resource";
import { calculateRect } from "@pod/utils/artwork/imageLayerUtils";

function resource(id: number, relation_id: number): IResource {
  return {
    id,
    relation_id,
    name: String(id),
    image: "",
    image_url: "/" + id + ".png",
    width: "80",
    height: "60",
    type: ResourceType.IMAGE,
    thumb_image: "",
    thumb_image_url: "",
    origin_image: "",
    color: "",
    order: 0,
  };
}
function category(id: number, pid: number, list: IResource[] = []): IResourceCategory {
  return {
    id,
    pid,
    list,
    name: String(id),
    type: ResourceDisplayType.THUMBNAIL,
    category_type: ResourceCategory.CLIPART_CATEGORY,
    thumb_image: "",
    thumb_image_url: "",
    isLeaf: !!list.length,
    children: [],
    children_type: "1",
    create_time: 0,
    create_time_text: "",
    json: { showThumbnails: "1", placeholder: "", switch: false },
  };
}
it("applies the correct group-specific rectangle in the real form and clears it for unpositioned selections", async () => {
  const saved = { left: 20, top: 30, width: 100, height: 90, angle: 40 };
  const a = resource(101, 11),
    b = resource(102, 12),
    c = resource(103, 13);
  const categories = [
    category(10, 0),
    category(11, 10, [a]),
    category(12, 10, [b]),
    category(13, 10, [c]),
  ];
  const layer: IArtworkLayer = {
    id: 1,
    layer_id: 1,
    title: "clipart group",
    pid: 0,
    visible: true,
    selectable: true,
    index_layer: 1,
    index_preview: 1,
    type: LayerType.IMAGE,
    url: "/base.png",
    property: {
      individuation_image: { option: ImageLayerOption.CLIPART_GROUP },
      clipartGroup: { group: { valueCategoryId: 10, valueDefaultGroup: 11, valueDefault: 101 } },
    },
    tools: {
      left: 100,
      top: 50,
      width: 80,
      height: 60,
      angle: 10,
      grouped_reposition: { 11: saved, 13: { ...saved, left: -8, angle: -20 } },
    },
  };
  const groups = { current: [] as IFormGroup[] };
  groups.current = await new ImageLayerForm(
    layer,
    categories,
    [layer],
    groups,
    true,
    undefined,
    undefined,
  ).create();
  const group = groups.current[0];
  const form = group.children.find((item) => item.key.endsWith("_clipart_group"))!;
  expect(calculateRect(layer, [layer])).toMatchObject({
    left: 120,
    top: 80,
    width: 100,
    height: 90,
    angle: 50,
  });
  form.updateLayer(categories[2]);
  group.children.find((item) => item.key.endsWith("_clipart"))!.updateLayer(b);
  expect(layer.tools.__reposition).toBeUndefined();
  expect(layer.url).toBe(b.image_url);
  expect(calculateRect(layer, [layer])).toMatchObject({
    left: 100,
    top: 50,
    width: 80,
    height: 60,
    angle: 10,
  });
  form.updateLayer(categories[3]);
  group.children.find((item) => item.key.endsWith("_clipart"))!.updateLayer(c);
  expect(calculateRect(layer, [layer])).toMatchObject({
    left: 92,
    top: 80,
    width: 100,
    height: 90,
    angle: -10,
  });
  form.updateLayer(categories[1]);
  expect(calculateRect(layer, [layer])).toMatchObject({
    left: 120,
    top: 80,
    width: 100,
    height: 90,
    angle: 50,
  });
});
