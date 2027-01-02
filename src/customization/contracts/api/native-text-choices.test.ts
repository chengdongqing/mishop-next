import { describe, expect, it } from "vite-plus/test";
import { resolveNativeTextChoices, normalizeNativeTextColor } from "./native-text-choices";
const resources = [
  {
    id: 676,
    category_type: "font_category",
    list: [
      { id: 677, type: "font", name: "GochiHand", image_url: "/api/customization/media/font-1" },
      { id: 678, type: "font", name: "BubbleBoop", image_url: "/api/customization/media/font-2" },
    ],
  },
  {
    id: 900,
    category_type: "color_category",
    list: [
      { id: 901, type: "color", color: "#aBc" },
      { id: 902, type: "color", color: "#FF0000" },
    ],
  },
];
const base = {
  type: "text",
  tools: { fill: "#FFF" },
  property: {
    base_text: { option: 1 },
    individuation_text: {
      option: 1,
      inputType: 1,
      inputFontChangeOn: true,
      fontSelectCategory: { value: 676, selectID: 677 },
      inputColorChangeOn: true,
      colorOption: 2,
    },
  },
};
describe("native text choices", () => {
  it("uses authored defaults, actual allowed font resource, free picker and explicit reset", () => {
    expect(resolveNativeTextChoices(base, resources, {})).toEqual({
      font: { id: 677, name: "GochiHand", url: "/api/customization/media/font-1" },
      color: "#ffffff",
    });
    expect(resolveNativeTextChoices(base, resources, { fontId: 678, color: "#E132FA" })).toEqual({
      font: { id: 678, name: "BubbleBoop", url: "/api/customization/media/font-2" },
      color: "#e132fa",
    });
    expect(resolveNativeTextChoices(base, resources, { fontId: null })).toEqual({
      color: "#ffffff",
    });
  });
  it("authorizes palette IDs only and restores base on explicit null", () => {
    const layer = structuredClone(base);
    Object.assign(layer.property.individuation_text, {
      colorOption: 1,
      colorSelectCategory: { value: 900, selectID: 901 },
    });
    expect(resolveNativeTextChoices(layer, resources, {}).color).toBe("#aabbcc");
    expect(resolveNativeTextChoices(layer, resources, { colorId: 902 }).color).toBe("#ff0000");
    expect(resolveNativeTextChoices(layer, resources, { colorId: null }).color).toBeUndefined();
    expect(() => resolveNativeTextChoices(layer, resources, { color: "#abcdef" })).toThrow();
    expect(() => resolveNativeTextChoices(layer, resources, { colorId: 677 })).toThrow();
  });
  it("blocks foreign font, disabled control, invalid colour, unsupported date/multicolor, external source", () => {
    for (const value of [
      { fontId: 900 },
      { fontId: "677" },
      { color: "url(javascript:foo)" },
      { colorId: 901 },
    ])
      expect(() => resolveNativeTextChoices(base, resources, value)).toThrow();
    const disabled = structuredClone(base);
    disabled.property.individuation_text.inputFontChangeOn = false;
    expect(() => resolveNativeTextChoices(disabled, resources, { fontId: 677 })).toThrow();
    const date = structuredClone(base);
    date.property.individuation_text.inputType = 3;
    expect(() => resolveNativeTextChoices(date, resources, {})).toThrow();
    const multi = structuredClone(base);
    multi.property.individuation_text.colorOption = 3;
    expect(() => resolveNativeTextChoices(multi, resources, {})).toThrow();
    const external = structuredClone(resources);
    Object.assign(external[0].list[0], { image_url: "https://outside.invalid/font.woff2" });
    expect(() => resolveNativeTextChoices(base, external, {})).toThrow();
    expect(normalizeNativeTextColor("#a0F")).toBe("#aa00ff");
  });
});

it("checks material choices against the released resource category, never buyer-supplied effect data", () => {
  const layer = structuredClone(base);
  Object.assign(layer.property.individuation_text, {
    inputMaterialChangeOn: true,
    materialSelectCategory: { value: 990, selectID: 991 },
  });
  const gold = {
    finish: "gold",
    color: "#dca638",
    intensity: 90,
    depth: 30,
    texture: 12,
    roughness: 12,
  };
  const titanium = {
    finish: "titanium",
    color: "#4a4f54",
    intensity: 100,
    depth: 40,
    texture: 30,
    roughness: 40,
  };
  const pool = [
    ...resources,
    {
      id: 990,
      category_type: "material_category",
      list: [
        { id: 991, type: "material", name: "Gold", material: gold },
        { id: 992, type: "material", name: "Titanium", material: titanium },
      ],
    },
  ];
  expect(resolveNativeTextChoices(layer, pool, {}).material?.effect.finish).toBe("gold");
  expect(resolveNativeTextChoices(layer, pool, {}).color).toBeUndefined();
  expect(resolveNativeTextChoices(layer, pool, { fontId: 678 }).font?.id).toBe(678);
  expect(() => resolveNativeTextChoices(layer, pool, { color: "#123456" })).toThrow();
  expect(resolveNativeTextChoices(layer, pool, { materialId: 992 }).material).toEqual({
    id: 992,
    name: "Titanium",
    effect: titanium,
  });
  expect(() => resolveNativeTextChoices(layer, pool, { materialId: 677 })).toThrow();
  expect(() => resolveNativeTextChoices(base, pool, { materialId: 992 })).toThrow();
});
