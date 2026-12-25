import { expect, it, vi } from "vite-plus/test";
import { PreviewSession } from "@pod/stores/preview/preview-session";
import type { IArtworkLayer } from "@pod/types/artwork";
import { ResourceType } from "@pod/enums/resource";
import type { IFormGroup, IFormItem } from "@pod/types/preview";

function group(id: number) {
  const layer = {
    id,
    layer_id: id,
    type: "image",
    title: "Synthetic group",
    visible: true,
    index_layer: id,
    property: {},
    tools: {},
  } as IArtworkLayer;
  const parent = {
    key: id + "__clipart_group",
    type: "imageSelect",
    value: undefined,
    updateLayer: vi.fn(),
  } as IFormItem;
  return {
    key: id + "_",
    layer,
    layerId: id,
    layer_id: id,
    label: "Synthetic group",
    required: true,
    children: [parent],
  } as IFormGroup;
}
it("publishes new stable view identity when grouped clipart adds/removes a child without replacing source group", () => {
  const a = group(2),
    b = group(3),
    session = new PreviewSession([a, b], [a.layer, b.layer], (layers, groups) => ({
      visibleGroups: groups,
      visibleLayers: layers,
    }));
  const first = session.getFieldView(a.key)!;
  const unrelated = session.getFieldView(b.key)!;
  const sourceParent = a.children[0];
  const child: IFormItem = {
    key: "2__clipart",
    type: "imageSelect",
    updateLayer: vi.fn(),
    select: {
      options: [
        {
          id: 1706,
          name: "Synthetic option",
          image_url: "/synthetic.png",
          width: "100",
          height: "100",
          image: "/synthetic.png",
          thumb_image: "/synthetic.png",
          thumb_image_url: "/synthetic.png",
          origin_image: "/synthetic.png",
          color: "",
          type: ResourceType.IMAGE,
          order: 1,
          relation_id: 1705,
        },
      ],
    },
  };
  sourceParent.value = 1705;
  a.children.push(child);
  session.publish();
  const next = session.getFieldView(a.key)!;
  expect(next).not.toBe(first);
  expect(next.children.map((x) => x.key)).toEqual(["2__clipart_group", "2__clipart"]);
  expect(first.children).toHaveLength(1);
  expect(next.children[0]).toBe(sourceParent);
  expect(next.children[1]).toBe(child);
  expect(session.getFieldView(b.key)).toBe(unrelated);
  const id = session.getItemRevision(child.key);
  child.value = 1706;
  session.publish();
  expect(session.getItemRevision(child.key)).toBeGreaterThan(id);
  expect(session.getFieldView(a.key)).toBe(next);
  expect(session.getFieldView(b.key)).toBe(unrelated);
  a.children.splice(1);
  session.publish();
  expect(session.getFieldView(a.key)?.children).toHaveLength(1);
  expect(next.children).toHaveLength(2);
});
