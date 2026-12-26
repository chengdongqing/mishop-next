import { expect, it, vi } from "vite-plus/test";
import { TextLayerForm } from "./TextLayerForm";
import { ParagraphLayerForm } from "../paragraph/ParagraphLayerForm";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { LayerType } from "@pod/enums/layer";
import { createCustomizationForm } from "@pod/hooks/front/usePreviewJson";
import { getText } from "@pod/utils/artwork/textLayerUtils";
import { orderConditionNodes, missingRequiredConditionAnswer } from "@pod/server/order-conditions";
vi.mock("@pod/utils/artwork/text-resize-layout", () => ({ fitWrappedText: () => 50 }));
const artwork = { id: 1060, clipart_categories: [] } as unknown as IArtwork;
function textLayer(option = 1) {
  return {
    id: 21,
    layer_id: 21,
    type: LayerType.TEXT,
    title: "Pet Name",
    visible: true,
    pid: 0,
    property: {
      base_text: { text: "Hachi", option: 1 },
      individuation_text: {
        option,
        inputType: 1,
        inputLimit: 6,
        requiredOn: true,
        placeholder: "Type a name",
        defaultValue: "old imported prefill ignored",
      },
    },
    tools: { text: "Hachi", fontFamily: "Arial", fontSize: 40 },
  } as unknown as IArtworkLayer;
}
async function build(l: IArtworkLayer) {
  return new TextLayerForm(l, [], [l], { current: [] }, undefined, "¥", "ltr").create();
}
it("shows authored canvas sample, never a buyer answer; clearing restores the sample", async () => {
  const layer = textLayer(),
    groups = await build(layer),
    item = groups[0].children[0];
  expect(item.value).toBeUndefined();
  expect(item.defaultValue).toBeUndefined();
  expect(getText(layer)).toBe("Hachi");
  expect(createCustomizationForm(groups, artwork)[0].write).toMatchObject({
    valueTextProperty: { text: "" },
  });
  const blank = { layer_id: 21, layer_type: "text", write: { text: "" } };
  expect(
    missingRequiredConditionAnswer(
      layer as any,
      orderConditionNodes([layer as any], [blank], [])[0],
      blank,
    ),
  ).toBe(true);
  item.value = "Max";
  await item.updateLayer("Max");
  expect(getText(layer)).toBe("Max");
  expect(createCustomizationForm(groups, artwork)[0].write).toMatchObject({
    valueTextProperty: { text: "Max" },
  });
  item.value = "";
  await item.updateLayer("");
  expect(getText(layer)).toBe("Hachi");
  expect(createCustomizationForm(groups, artwork)[0].write).toMatchObject({
    valueTextProperty: { text: "" },
  });
  expect(await build(textLayer(0))).toEqual([]);
});
it("displays exact optional paragraph sample without prefilling or submitting it", async () => {
  const quote = "I love my dog \nforever and ever";
  const layer = {
    id: 24,
    layer_id: 24,
    type: LayerType.PARAGRAPH,
    title: "Custom quote",
    visible: true,
    property: {
      base_paragraph: { text: quote },
      individuation_paragraph: { option: 1, defaultValue: quote },
    },
    tools: { text: quote, fontSize: 50 },
  } as unknown as IArtworkLayer;
  const groups = await new ParagraphLayerForm(
    layer,
    [],
    [layer],
    { current: [] },
    undefined,
  ).create();
  expect(groups[0].children[0].value).toBeUndefined();
  expect(getText(layer)).toBe(quote);
  expect(createCustomizationForm(groups, artwork)[0].write).toMatchObject({
    valueTextProperty: { text: "" },
  });
});
