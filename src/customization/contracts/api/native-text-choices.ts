import { material, type Material } from "../../utils/artwork/material.ts";
/** Server-side text personalization resolver shared by preview validation, canonical handoff and print.
 * All URLs originate in the immutable authorized resource list, never buyer input. */
const object = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const id = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x > 0;
const flag = (x: unknown) => x === true || x === 1 || x === "1" || x === "true";
function fail(message: string): never {
  throw Error(message);
}
export function normalizeNativeTextColor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return;
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(raw))
    return (
      "#" +
      raw
        .slice(1)
        .split("")
        .map((x) => x + x)
        .join("")
        .toLowerCase()
    );
}
const fontName = (name: unknown): name is string =>
  typeof name === "string" &&
  name.length > 0 &&
  name.length <= 200 &&
  Array.from(name).every(
    (c) => c.charCodeAt(0) >= 32 && ![34, 39, 59, 92, 123, 125].includes(c.charCodeAt(0)),
  );
const localFont = (url: unknown): url is string =>
  typeof url === "string" &&
  /^\/(?:api\/(?:customization\/)?(?:media|google-font|v1\/assets|v1\/fonts\/google\/assets)\/|pod-(?:fonts|assets)\/)[A-Za-z0-9._/-]+$/.test(
    url,
  ) &&
  !url.includes("..") &&
  !url.includes("//");
export function resolveNativeTextChoices(
  rawLayer: unknown,
  resources: readonly unknown[],
  rawValue: unknown,
): {
  font?: { id: number; name: string; url: string };
  color?: string;
  material?: { id: number; name: string; effect: Material };
} {
  const layer = object(rawLayer),
    p = object(layer.property),
    tools = object(layer.tools);
  const cfg = object(layer.type === "paragraph" ? p.individuation_paragraph : p.individuation_text),
    value = object(rawValue);
  const enabled = Number(cfg.option) === 1;
  const materialOn = enabled && layer.type === "text" && flag(cfg.inputMaterialChangeOn);
  const fontOn = enabled && flag(cfg.inputFontChangeOn),
    colorOn = enabled && flag(cfg.inputColorChangeOn) && !materialOn;
  if (!materialOn && value.materialId !== undefined) fail("该文字不允许自选工艺");
  if (!fontOn && value.fontId !== undefined) fail("该文字不允许自选字体");
  if (!colorOn && (value.colorId !== undefined || value.color !== undefined))
    fail("该文字不允许自选颜色");
  if (enabled && Number(cfg.inputType) === 3) fail("暂不支持日期定制交接");
  if (
    (fontOn || colorOn) &&
    (Number(object(p.base_text).option) === 2 ||
      list(layer.multiple_control).some((v) => ["font", "color"].includes(String(object(v).type))))
  )
    fail("暂不支持联动自选字体或颜色");
  function category(config: Record<string, unknown>, type: string) {
    const categoryId = config.value;
    if (!id(categoryId)) fail("自选文字资源分类无效");
    const matches = resources
      .map(object)
      .filter((r) => r.id === categoryId && r.category_type === type);
    if (matches.length !== 1) fail("自选文字资源分类无效");
    const options = list(matches[0].list).map(object);
    if (
      !options.length ||
      options.some((o) => !id(o.id)) ||
      new Set(options.map((o) => o.id)).size !== options.length
    )
      fail("自选文字资源无效");
    return options;
  }
  function pick(options: Record<string, unknown>[], candidate: unknown, configured: unknown) {
    const selected = candidate === undefined ? configured : candidate;
    if (selected === undefined || selected === null) return;
    if (!id(selected)) fail("自选文字资源编号无效");
    const option = options.find((o) => o.id === selected);
    if (!option) fail("自选文字资源不属于已发布分类");
    return option;
  }
  const result: {
    font?: { id: number; name: string; url: string };
    color?: string;
    material?: { id: number; name: string; effect: Material };
  } = {};
  if (fontOn) {
    const config = object(cfg.fontSelectCategory),
      options = category(config, "font_category");
    const fontOption = (o: Record<string, unknown>) =>
      o.type === "font" && fontName(o.name) && localFont(o.image_url ?? o.image);
    if (options.some((o) => !fontOption(o))) fail("自选字体含未授权或无效资源");
    // Validate configured default even if buyer explicitly chooses another option.
    pick(options, undefined, config.selectID);
    const o = pick(options, value.fontId, config.selectID);
    if (o)
      result.font = { id: Number(o.id), name: String(o.name), url: String(o.image_url ?? o.image) };
  }
  if (colorOn) {
    const mode = Number(cfg.colorOption);
    if (mode === 1) {
      if (value.color !== undefined) fail("此文字只允许从色板选择颜色");
      const config = object(cfg.colorSelectCategory),
        options = category(config, "color_category");
      if (options.some((o) => o.type !== "color" || !normalizeNativeTextColor(o.color)))
        fail("自选色板含无效颜色");
      pick(options, undefined, config.selectID);
      const o = pick(options, value.colorId, config.selectID);
      if (o) result.color = normalizeNativeTextColor(o.color)!;
    } else if (mode === 2) {
      if (value.colorId !== undefined) fail("此文字只允许使用取色器");
      const color = normalizeNativeTextColor(value.color === undefined ? tools.fill : value.color);
      if (!color) fail("自选文字颜色无效");
      result.color = color;
    } else fail("暂不支持此文字颜色选择方式");
  }
  if (materialOn) {
    const config = object(cfg.materialSelectCategory),
      options = category(config, "material_category");
    if (
      options.some(
        (o) =>
          o.type !== "material" || typeof o.name !== "string" || !material(o.material as Material),
      )
    )
      fail("工艺资源无效");
    pick(options, undefined, config.selectID);
    const selected = pick(options, value.materialId, config.selectID);
    if (selected)
      result.material = {
        id: Number(selected.id),
        name: String(selected.name),
        effect: material(selected.material as Material)!,
      };
  }
  return result;
}
