// @vitest-environment jsdom
import { expect, it } from "vite-plus/test";
import { TextLayerForm } from "./TextLayerForm";
import { createCustomizationForm } from "@pod/hooks/front/usePreviewJson";
import { newMaterial } from "@pod/utils/artwork/material";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { IResourceCategory } from "@pod/types/resource";
import type { IFormGroup } from "@pod/types/preview";
import { resolveNativeTextChoices } from "@pod/contracts/api/native-text-choices";

const category = {
  id: 100,
  name: "Wallet",
  category_type: "material_category",
  type: "2",
  json: { showThumbnails: "1" },
  list: [
    { id: 101, name: "Gold", type: "material", material: newMaterial("gold") },
    { id: 102, name: "Titanium", type: "material", material: newMaterial("titanium") },
  ],
} as unknown as IResourceCategory;
function fixture(enabled: boolean, textEnabled: boolean) {
  const layer = {
    id: 1,
    layer_id: 1,
    type: "text",
    title: "Name",
    visible: true,
    tools: { text: "James", fill: "#000000" },
    property: {
      base_text: { text: "James", option: 1 },
      individuation_text: {
        option: textEnabled ? 1 : 0,
        inputType: 1,
        inputMaterialChangeOn: enabled,
        materialTitle: "工艺",
        materialSelectCategory: { value: 100, selectID: 101 },
      },
    },
  } as unknown as IArtworkLayer;
  const ref: { current: IFormGroup[] } = { current: [] };
  return {
    layer,
    ref,
    build: () => new TextLayerForm(layer, [category], [layer], ref, undefined, "¥", "ltr").create(),
  };
}
it("shows authorized category material choices, changes appearance, records ID and leaves fixed text unchanged", async () => {
  for (const textEnabled of [true]) {
    const { layer, ref, build } = fixture(true, textEnabled);
    const groups = await build();
    ref.current = groups;
    const field = groups
      .flatMap((group) => group.children)
      .find((item) => item.key.endsWith("_material"))!;
    expect(field.select?.dropdownMode).toBe(true);
    expect(field.select?.options.map((item) => item.id)).toEqual([101, 102]);
    expect(layer.tools.material?.finish).toBe("gold");
    await field.updateLayer(category.list[1]);
    expect(layer.tools.material?.finish).toBe("titanium");
    expect(layer.tools.text).toBe("James");
    const artwork = { clipart_categories: [category] } as unknown as IArtwork;
    const notes = createCustomizationForm(groups, artwork);
    expect(notes).toHaveLength(1);
    expect(notes[0].write).toMatchObject({ materialId: 102 });
    expect(
      resolveNativeTextChoices(layer, [category], { materialId: 102 }).material?.effect.finish,
    ).toBe("titanium");
  }
});
it("does not expose a material choice when switched off", async () => {
  const { build } = fixture(false, true);
  expect(
    (await build())
      .flatMap((group) => group.children)
      .some((item) => item.key.endsWith("_material")),
  ).toBe(false);
});

it("allows no default material instead of silently choosing the first resource", async () => {
  const { layer, build } = fixture(true, true);
  layer.property.individuation_text!.materialSelectCategory!.selectID = null;
  const groups = await build();
  const field = groups
    .flatMap((group) => group.children)
    .find((item) => item.key.endsWith("_material"))!;
  expect(field.value).toBeNull();
  expect(layer.tools.material).toBeUndefined();
  expect(resolveNativeTextChoices(layer, [category], {}).material).toBeUndefined();
  await field.updateLayer(category.list[1]);
  expect(layer.tools.material?.finish).toBe("titanium");
  await field.updateLayer(undefined);
  expect(layer.tools.material).toBeUndefined();
});

it("disables all material selection when text personalization is off, even with stale material settings", async () => {
  const { layer, build } = fixture(true, false);
  expect(
    (await build())
      .flatMap((group) => group.children)
      .some((item) => item.key.endsWith("_material")),
  ).toBe(false);
  expect(resolveNativeTextChoices(layer, [category], {}).material).toBeUndefined();
  expect(() => resolveNativeTextChoices(layer, [category], { materialId: 101 })).toThrow(
    "不允许自选工艺",
  );
});
