import { resourceSignature } from "./resource-content.ts";
import { registerImportedFonts } from "./font-library-registration.ts";
import { sourceDependency } from "./teeinblue-dependencies.ts";
import { textSourceMetadata } from "./teeinblue-text.ts";
import { googleFontRequest, type ImportedGoogleFonts } from "./teeinblue-google-fonts.ts";
import { groupedCategoryDisplay } from "./teeinblue-display.ts";
import { domain, DomainError } from "../domain.ts";
import type { State, Row } from "../seed";
import type { TeeinblueImportWarning } from "../../contracts/api/imports";
import {
  id,
  assetUrl,
  label,
  list,
  number,
  record,
  records,
  PLACEHOLDER,
  type RecordValue,
} from "./teeinblue-source.ts";

type Option = {
  id: number;
  categoryId: number;
  name: string;
  sourceId: string;
  rawUrl: string;
  rawThumbnail?: string;
};
type Category = {
  id: number;
  parentId: number;
  type: string;
  options: Option[];
};
type Resources = {
  categories: Map<string, Category>;
  options: Map<string, Option>;
  paths: Map<string, Option[]>;
  categoryIds: number[];
};
const categoryTable: Record<string, string> = {
  clipart: "custom_cli_part_category",
  additional_option: "custom_additional_options",
  font_category: "custom_font_category",
};
function warn(warnings: TeeinblueImportWarning[], code: string, item: string, message: string) {
  if (warnings.length < 1000) warnings.push({ code, item, message });
}
function nativeResource(state: State, table: string, data: Row) {
  const result = domain(state, table, "create", data, true) as Row;
  if (!Number.isSafeInteger(result.id) || result.id <= 0) throw new DomainError("创建导入资源失败");
  return Number(result.id);
}
function localAsset(value: unknown, assets?: ReadonlyMap<string, string>): string | undefined {
  const result = typeof value === "string" ? assets?.get(value) : undefined;
  return result && /^\/api\/customization\/media\/[a-f0-9-]{32,128}$/i.test(result)
    ? result
    : undefined;
}
function graphic(value: unknown, assets?: ReadonlyMap<string, string>) {
  return localAsset(value, assets) || PLACEHOLDER;
}
function display(type: unknown) {
  return type === "dropdown" ? "2" : type === "radio" ? "3" : "1";
}
function registerOptionPath(r: Resources, option: Option, path: unknown) {
  if (typeof path !== "string" || !path) return;
  for (const key of new Set([path, assetUrl(path)].filter((x): x is string => !!x))) {
    const refs = r.paths.get(key) || [];
    if (!refs.some((o) => o.id === option.id)) refs.push(option);
    r.paths.set(key, refs);
  }
}
function addResource(
  state: State,
  resources: Resources,
  category: Category,
  source: RecordValue,
  idx: number,
  assets: ReadonlyMap<string, string> | undefined,
  mediaByKey: ReadonlyMap<string, Row>,
  warnings: TeeinblueImportWarning[],
  item: string,
) {
  const sourceId = id(source.id);
  if (!sourceId || resources.options.has(sourceId)) {
    warn(warnings, "option-id", item, "选项标识缺失或重复，已跳过");
    return;
  }
  const name = label(source.name, "Option " + (idx + 1));
  const isFont = category.type === "font_category";
  const path =
    typeof source.url === "string" && source.url
      ? source.url
      : typeof source.thumbnail === "string"
        ? source.thumbnail
        : "";
  // A text-only option has no image to restore. Only a genuine clipart
  // source path warrants an unavailable-asset placeholder.
  const expectsClipart = category.type === "clipart" && Boolean(path.trim());
  const image = localAsset(path, assets) || (expectsClipart ? PLACEHOLDER : "");
  const thumb =
    localAsset(source.thumbnail, assets) ||
    (!isFont ? localAsset(path, assets) : undefined) ||
    (expectsClipart ? PLACEHOLDER : "");
  // The downloader has already verified these exact primary image bytes.
  const mediaKey = localAsset(path, assets)?.split("/").at(-1);
  const media = mediaKey ? mediaByKey.get(mediaKey) : undefined;
  const width = Number(media?.width),
    height = Number(media?.height);
  const dimensions =
    category.type === "clipart" &&
    typeof media?.mime === "string" &&
    media.mime.startsWith("image/") &&
    Number.isSafeInteger(width) &&
    width > 0 &&
    Number.isSafeInteger(height) &&
    height > 0 &&
    width * height <= 40_000_000
      ? { width: String(width), height: String(height) }
      : {};
  const nid = nativeResource(state, "custom_resource_relation", {
    name,
    relation_id: category.id,
    order: idx + 1,
    type: category.type === "additional_option" ? "addition" : isFont ? "font" : "image",
    image,
    image_url: image,
    thumb_image: thumb,
    thumb_image_url: thumb,
    ...(isFont ? { origin_name: name } : {}),
    ...(typeof source.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(source.color)
      ? { color: source.color }
      : {}),
    ...dimensions,
  });
  const ref: Option = {
    id: nid,
    categoryId: category.id,
    name,
    sourceId,
    rawUrl: path,
    rawThumbnail: typeof source.thumbnail === "string" ? source.thumbnail : "",
  };
  category.options.push(ref);
  resources.options.set(sourceId, ref);
  registerOptionPath(resources, ref, path);
  registerOptionPath(resources, ref, ref.rawThumbnail);

  if (isFont && !image)
    warn(warnings, "font-license", item, "字体文件未验证授权，保留字体名称供手动替换");
}
/** Coalesce only fully verified resource trees. An unresolved source image
 * is not evidence of identical content, even when both use a placeholder. */
function reuseEquivalentTrees(state: State, r: Resources, unresolved: Set<number>) {
  const staged = new Set(r.categoryIds);
  const optionRows = state.records.custom_resource_relation ?? [];
  function options(id: number) {
    return optionRows.filter((row) => Number(row.relation_id) === id);
  }
  function treeSignature(table: string, row: Row, path = new Set<number>()): string {
    if (path.has(row.id)) return "cycle:" + row.id;
    const next = new Set([...path, row.id]);
    const children = (state.records[table] ?? []).filter((child) => Number(child.pid) === row.id);
    return JSON.stringify([
      resourceSignature(row, true),
      options(row.id)
        .map((o) => resourceSignature(o))
        .sort(),
      children.map((child) => treeSignature(table, child, next)).sort(),
    ]);
  }
  function verified(table: string, row: Row): boolean {
    if (unresolved.has(row.id)) return false;
    return !(state.records[table] ?? []).some(
      (child) => Number(child.pid) === row.id && staged.has(child.id) && !verified(table, child),
    );
  }
  function remap(table: string, from: Row, to: Row) {
    const oldId = from.id,
      newId = to.id;
    const available = options(newId).slice();
    const ids = new Map<number, number>();
    for (const o of options(oldId)) {
      const index = available.findIndex((item) => resourceSignature(item) === resourceSignature(o));
      if (index < 0) throw new DomainError("相同资源选项映射失败");
      ids.set(o.id, available.splice(index, 1)[0].id);
    }
    for (const category of r.categories.values()) {
      if (category.id === oldId) {
        category.id = newId;
        for (const option of category.options) {
          option.id = ids.get(option.id) ?? option.id;
          option.categoryId = newId;
        }
      }
      if (category.parentId === oldId) category.parentId = newId;
    }
    const children = (state.records[table] ?? []).filter((child) => Number(child.pid) === oldId);
    const candidates = (state.records[table] ?? [])
      .filter((child) => Number(child.pid) === newId)
      .slice();
    for (const child of children) {
      const index = candidates.findIndex(
        (c) => treeSignature(table, c) === treeSignature(table, child),
      );
      if (index < 0) throw new DomainError("相同资源子类别映射失败");
      remap(table, child, candidates.splice(index, 1)[0]);
    }
    const list = state.records[table];
    list.splice(list.indexOf(from), 1);
    for (let i = optionRows.length - 1; i >= 0; i--)
      if (Number(optionRows[i].relation_id) === oldId) optionRows.splice(i, 1);
    r.categoryIds = r.categoryIds.map((id) => (id === oldId ? newId : id));
  }
  for (const table of new Set(Object.values(categoryTable))) {
    const list = state.records[table] ?? [];
    for (const row of list.filter((row) => staged.has(row.id) && !Number(row.pid))) {
      if (!verified(table, row)) continue;
      const candidate = list.find(
        (other) =>
          !staged.has(other.id) &&
          !Number(other.pid) &&
          treeSignature(table, row) === treeSignature(table, other),
      );
      if (candidate) remap(table, row, candidate);
    }
  }
}
function importResources(
  state: State,
  config: RecordValue,
  warnings: TeeinblueImportWarning[],
  assets?: ReadonlyMap<string, string>,
): Resources {
  const r: Resources = {
    categories: new Map(),
    options: new Map(),
    paths: new Map(),
    categoryIds: [],
  };
  const mediaByKey = new Map(
    (state.records.media ?? [])
      .filter((m) => typeof m.key === "string")
      .map((m) => [String(m.key), m]),
  );
  const unresolved = new Set<number>();
  const source = records(config.clipart_categories),
    pending = new Map<string, RecordValue>();
  for (const c of source) {
    const cid = id(c.id),
      type = String(c.type);
    if (!cid || pending.has(cid) || !Object.hasOwn(categoryTable, type)) {
      warn(warnings, "category-type", "category " + cid, "资源类别标识或类型不受支持，已跳过");
      continue;
    }
    pending.set(cid, c);
  }
  // Only categories that are actual parents of clipart subcategories use
  // the vendor grouped chooser's null/absent default (dropdown).
  const groupedParents = new Set(
    [...pending.values()]
      .filter((c) => c.type === "clipart" && pending.get(id(c.parent_id))?.type === "clipart")
      .map((c) => id(c.parent_id)),
  );
  const create = (cid: string, c: RecordValue, parentId: number) => {
    const type = String(c.type),
      nid = nativeResource(state, categoryTable[type], {
        name: label(c.name, "Imported category " + cid),
        pid: parentId,
        type: display(c.display_type),
        children_type: groupedCategoryDisplay(c.children_display_type, groupedParents.has(cid)),
        // Category selectors fall back to their real name, not fabricated pictures.
        thumb_image: localAsset(c.thumbnail, assets) || "",
        thumb_image_url: localAsset(c.thumbnail, assets) || "",
        json: {
          placeholder: label(c.placeholder, "Select"),
          showThumbnails: "1",
          switch: Boolean(c.show_clipart_name),
        },
      });
    const cat = { id: nid, parentId, type, options: [] };
    r.categories.set(cid, cat);
    r.categoryIds.push(nid);
    if (
      (typeof c.thumbnail === "string" && c.thumbnail && !localAsset(c.thumbnail, assets)) ||
      records(c.options).some((o) => {
        const path = typeof o.url === "string" && o.url ? o.url : o.thumbnail;
        return typeof path === "string" && !!path && !localAsset(path, assets);
      })
    )
      unresolved.add(nid);
    records(c.options).forEach((o, index) =>
      addResource(
        state,
        r,
        cat,
        o,
        index,
        assets,
        mediaByKey,
        warnings,
        "category " + cid + " option " + id(o.id),
      ),
    );
  };
  while (pending.size) {
    let progress = false;
    for (const [cid, c] of pending) {
      const parent = id(c.parent_id);
      if (parent && pending.has(parent)) continue;
      const mapped = parent ? r.categories.get(parent) : undefined;
      if (parent && (!mapped || mapped.type !== c.type))
        warn(
          warnings,
          "category-parent",
          "category " + cid,
          "上级分类不存在或类型不同，已作为顶级分类导入",
        );
      create(cid, c, mapped && mapped.type === c.type ? mapped.id : 0);
      pending.delete(cid);
      progress = true;
    }
    if (!progress) {
      for (const [cid, c] of pending) {
        warn(warnings, "category-cycle", "category " + cid, "分类存在循环依赖，已作为顶级分类导入");
        create(cid, c, 0);
      }
      pending.clear();
    }
  }
  reuseEquivalentTrees(state, r, unresolved);
  return r;
}
function descendants(r: Resources, root: number): Set<number> {
  const result = new Set([root]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of r.categories.values())
      if (result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id);
        changed = true;
      }
  }
  return result;
}
function optionFor(
  r: Resources,
  value: unknown,
  category?: Category,
  grouped = false,
): Option | undefined {
  const allowed = category
    ? grouped
      ? descendants(r, category.id)
      : new Set([category.id])
    : undefined;
  const direct = r.options.get(id(value));
  if (direct && (!allowed || allowed.has(direct.categoryId))) return direct;
  if (typeof value === "string") {
    const matches = (r.paths.get(value) || r.paths.get(assetUrl(value) || "") || []).filter(
      (o) => !allowed || allowed.has(o.categoryId),
    );
    if (matches.length === 1) return matches[0];
    const named = [...r.options.values()].filter(
      (o) => o.name === value && (!allowed || allowed.has(o.categoryId)),
    );
    if (named.length === 1) return named[0];
  }
}
function geometry(source: RecordValue, fallbackWidth = 100, fallbackHeight = 100) {
  return {
    left: number(source.left),
    top: number(source.top),
    width: number(source.width, fallbackWidth, 0, 24000),
    height: number(source.height, fallbackHeight, 0, 24000),
    angle: number(source.rotate, 0, -3600, 3600),
    originX: "left",
    originY: "top",
  };
}
function typeOf(l: RecordValue): string {
  if (l.type === "clipart" || l.type === "image" || l.type === "static_image") return "image";
  if (l.type === "form_element" || l.type === "option") return "option";
  if (
    ["text", "paragraph", "group", "color", "product", "calendar", "neon"].includes(String(l.type))
  )
    return String(l.type);
  return "image";
}
function addInlineOptions(
  state: State,
  r: Resources,
  layer: RecordValue,
  warnings: TeeinblueImportWarning[],
  item: string,
) {
  const cid = nativeResource(state, "custom_additional_options", {
    name: label(layer.form_label || layer.name, "Imported options"),
    pid: 0,
    type: "3",
    json: { placeholder: "Select", showThumbnails: "0", switch: true },
  });
  const cat: Category = {
    id: cid,
    parentId: 0,
    type: "additional_option",
    options: [],
  };
  r.categoryIds.push(cid);
  // Inline form-element option names are unique only in their source layer.
  for (const [index, o] of records(layer.options).entries()) {
    const sourceId = id(o.id) || "opt-" + index;
    const nid = nativeResource(state, "custom_resource_relation", {
      name: label(o.name, "Option " + (index + 1)),
      relation_id: cid,
      order: index + 1,
      type: "addition",
      image: "",
      image_url: "",
      thumb_image: "",
      thumb_image_url: "",
    });
    cat.options.push({
      id: nid,
      categoryId: cid,
      name: label(o.name, "Option " + (index + 1)),
      sourceId,
      rawUrl: "",
    });
    if (o.addons)
      warn(
        warnings,
        "option-addon",
        item + " option " + sourceId,
        "附加收费规则须手动核对，未启用收费",
      );
  }
  const table = "custom_additional_options";
  const group = state.records[table].find((row) => row.id === cid)!;
  const relationRows = state.records.custom_resource_relation ?? [];
  const children = relationRows.filter((row) => row.relation_id === cid);
  const signature = JSON.stringify(children.map((row) => resourceSignature(row)).sort());
  const existing = state.records[table].find(
    (row) =>
      row.id !== cid &&
      resourceSignature(row, true) === resourceSignature(group, true) &&
      JSON.stringify(
        relationRows
          .filter((o) => o.relation_id === row.id)
          .map((o) => resourceSignature(o))
          .sort(),
      ) === signature,
  );
  if (existing) {
    const available = relationRows.filter((row) => row.relation_id === existing.id);
    for (const option of cat.options) {
      const child = children.find((row) => row.id === option.id)!;
      const index = available.findIndex(
        (row) => resourceSignature(row) === resourceSignature(child),
      );
      option.id = available.splice(index, 1)[0].id;
      option.categoryId = existing.id;
    }
    cat.id = existing.id;
    r.categoryIds = r.categoryIds.map((id) => (id === cid ? existing.id : id));
    state.records[table] = state.records[table].filter((row) => row.id !== cid);
    state.records.custom_resource_relation = relationRows.filter((row) => row.relation_id !== cid);
  }
  return cat;
}
function layerCategory(r: Resources, l: RecordValue, inline: Map<string, Category>) {
  return l.type === "form_element"
    ? inline.get(id(l.id))
    : r.categories.get(
        id(
          l.form_type === "grouped_clipart" || !l.clipart
            ? l.grouped_clipart || l.clipart || l.additional_option
            : l.clipart,
        ),
      );
}
function conditionValue(
  r: Resources,
  source: RecordValue,
  value: unknown,
  inline: Map<string, Category>,
): number | string | undefined {
  const type = typeOf(source);
  if (type === "text" || type === "paragraph")
    return typeof value === "string" ? value.slice(0, 200) : undefined;
  const cat = layerCategory(r, source, inline);
  if (!cat) return;
  if (source.type === "form_element")
    return cat.options.find((o) => o.sourceId === id(value) || o.name === value)?.id;
  if (source.grouped_clipart && source.form_type === "grouped_clipart") {
    const selected = r.categories.get(id(value));
    if (selected && descendants(r, cat.id).has(selected.id)) return selected.id;
    const opt = optionFor(r, value, cat, true);
    return opt?.categoryId;
  }
  return optionFor(r, value, cat, Boolean(source.grouped_clipart))?.id;
}
function mapCondition(
  r: Resources,
  source: RecordValue,
  sourceLayers: Map<string, RecordValue>,
  ids: Map<string, number>,
  inline: Map<string, Category>,
  warnings: TeeinblueImportWarning[],
  item: string,
) {
  if (!source.dependency) return undefined;
  const dep = sourceDependency(source.dependency),
    rules = dep.rules,
    mapped: RecordValue[] = [];
  for (const rule of rules) {
    const targetId = id(rule.element),
      target = sourceLayers.get(targetId),
      nid = ids.get(targetId);
    const vals = Array.isArray(rule.value) ? rule.value : [rule.value];
    const resolved = target && nid ? vals.map((v) => conditionValue(r, target, v, inline)) : [];
    if (
      !target ||
      !nid ||
      nid === ids.get(id(source.id)) ||
      !resolved.length ||
      resolved.some((v) => v === undefined)
    ) {
      warn(
        warnings,
        "condition-unresolved",
        item,
        "条件选项或目标无法对应，保留默认可见状态，需手动核对",
      );
      return undefined;
    }
    const valueType = typeOf(target);
    const values = resolved as (number | string)[];
    if (values.some((v) => typeof v === "string") && values.length !== 1) {
      warn(warnings, "condition-text", item, "多字符串条件不受支持，需手动核对");
      return;
    }
    mapped.push({
      id: mapped.length + 1,
      watch_option: nid,
      desired_value: typeof values[0] === "string" ? values[0] : values,
      combination_operator: dep.matchType === "any" ? "or" : "and",
      valueType,
    });
  }
  if (!mapped.length || !["show", "hide"].includes(String(dep.action))) {
    warn(warnings, "condition-rule", item, "条件规则未识别，需手动核对");
    return;
  }
  if (mapped.length === 1 && dep.action === "show" && Array.isArray(mapped[0].desired_value)) {
    const m = mapped[0];
    return {
      type: 1,
      layer: {
        value: m.watch_option,
        valueType: m.valueType,
        valueTargetIds: m.desired_value,
      },
      loadOn: dep.loadOn,
    };
  }
  return {
    type: 2,
    loadOn: dep.loadOn,
    layers: { action: dep.action, options: mapped },
  };
}
function mapLayer(
  state: State,
  r: Resources,
  l: RecordValue,
  item: string,
  sourceLayers: Map<string, RecordValue>,
  ids: Map<string, number>,
  inline: Map<string, Category>,
  index: number,
  previewIndex: number,
  warnings: TeeinblueImportWarning[],
  assets?: ReadonlyMap<string, string>,
  googleFonts?: ImportedGoogleFonts,
): Row {
  const lid = ids.get(id(l.id))!,
    type = typeOf(l),
    property: Row = {},
    content = label(l.form_label || l.name, "Imported layer " + index);
  let parent = ids.get(id(l.group_id)) || 0;
  if (parent && (sourceLayers.get(id(l.group_id))?.type !== "group" || parent === lid)) {
    warn(warnings, "layer-parent", item, "分组引用不合法，已移至顶层");
    parent = 0;
  }
  const dep = mapCondition(r, l, sourceLayers, ids, inline, warnings, item);
  if (dep) property.condition = dep;
  const out: Row = {
    id: lid,
    layer_id: lid,
    title: content,
    type,
    pid: parent,
    index_layer: index,
    index_preview: previewIndex,
    visible: dep
      ? true
      : l.dependency
        ? sourceDependency(l.dependency).loadOn || l.visible !== false
        : l.visible !== false,
    selectable: !l.locked,
    property,
    tools: geometry(l),
  };
  if (type === "group") {
    out.tools = {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      angle: 0,
      originX: "left",
      originY: "top",
    };
    return out;
  }
  if (type === "image") {
    property.imageUpload = {
      type: 2,
      minimumSize: { enabled: false },
      uploadStyle: { enabled: false, type: 1 },
      customShape: { enabled: false, type: 1 },
      imageEffectSet: {
        imageEffectList: [],
        imageEffects: [],
        original_img_url: "",
      },
    };
    out.url = graphic(l.url, assets);
    const cat = layerCategory(r, l, inline),
      grouped = l.form_type === "grouped_clipart" || (Boolean(l.grouped_clipart) && !l.clipart);
    const direct = r.categories.get(id(l.clipart)),
      group = r.categories.get(id(l.grouped_clipart));
    const selected = optionFor(r, l.default_value ?? l.url, grouped ? group : direct, grouped);
    out.url =
      localAsset(l.url, assets) ||
      localAsset(l.default_value, assets) ||
      localAsset(selected?.rawUrl, assets) ||
      PLACEHOLDER;

    let mode = 0;
    if (l.form_type === "linked") {
      const linked = ids.get(id(l.linked)),
        target = sourceLayers.get(id(l.linked));
      if (
        linked &&
        linked !== lid &&
        target &&
        typeOf(target) === "image" &&
        target.form_type !== "linked"
      ) {
        mode = 4;
        property.anotherLayer = { layer: linked };
      } else warn(warnings, "linked-layer", item, "共享图层引用缺失或循环，已保留独立图片");
    } else if (l.form_type === "photo") {
      mode = 3;
      property.imageUpload = {
        ...property.imageUpload,
        title: content,
        requiredOn: Boolean(l.required),
        uploadRemark: label(l.photo_hint, "Upload image"),
        type: l.enable_cropper ? 2 : 1,
        useCutOut: false,
      };
      if (l.remove_bg) warn(warnings, "remove-background", item, "未启用外部 AI 去背景服务");
    } else if (grouped && group) {
      mode = 2;
      // The native parent selector lists immediate child categories, never
      // the parent itself or a deeper/unrelated category. Preserve only an
      // actually selectable default.
      const selectedGroup =
        selected &&
        [...r.categories.values()].find(
          (c) => c.id === selected.categoryId && c.parentId === group.id,
        );
      const fallbackGroup = direct?.parentId === group.id ? direct.id : null;
      property.clipartGroup = {
        title: content,
        requiredOn: Boolean(l.required),
        placeholder: label(l.form_placeholder, "Choose an image"),
        group: {
          valueCategoryId: group.id,
          valueDefaultGroup: selectedGroup?.id ?? fallbackGroup,
          valueDefault: selectedGroup && selected ? selected.id : null,
        },
      };
    } else if (direct && l.form_type !== "static") {
      mode = 1;
      property.clipart = {
        title: content,
        requiredOn: Boolean(l.required),
        category: {
          valueCategoryId: direct.id,
          valueDefault: selected?.id || null,
        },
      };
    } else if ((l.clipart || l.grouped_clipart) && !cat)
      warn(warnings, "clipart-category", item, "剪贴画类别缺失，已保留普通图片图层");
    property.individuation_image = {
      option: mode,
      layerToggle: Boolean(l.form_visibility),
      layerDefaultEnable: l.form_visibility_value !== false,
    };
    // A source may be intentionally invisible as artwork yet still supply a
    // buyer choice referenced by another layer. Native visible=false makes
    // that source unavailable to conditions. Preserve selector-only behavior
    // with an invisible canvas image instead of a dead rule.
    const watched = [...sourceLayers.values()].some((other) =>
      sourceDependency(other.dependency).rules.some((rule) => id(rule.element) === id(l.id)),
    );
    if (l.visible === false && !l.dependency && mode > 0 && mode !== 4 && watched) {
      out.visible = true;
      out.tools.opacity = 0;
      property.individuation_image.renderToCanvas = false;
      warn(
        warnings,
        "selector-only",
        item,
        "隐藏的源选择图层用于条件控制；保留表单选项，画布透明显示",
      );
    }

    if (l.clipart_reposition && typeof l.clipart_reposition === "object")
      out.tools.clipart_reposition = geometry(record(l.clipart_reposition));
    const reposition: Row = {};
    for (const s of records(l.grouped_reposition)) {
      const c = r.categories.get(id(s.id));
      const opt = optionFor(r, s.id, group, true);
      const key = c?.id || opt?.categoryId;
      if (key) reposition[key] = geometry(s);
      else warn(warnings, "reposition-target", item, "部分剪贴画重新定位目标未找到");
    }
    if (Object.keys(reposition).length) out.tools.grouped_reposition = reposition;
    if (l.photo_replace && mode !== 0 && mode !== 3 && mode !== 4)
      warn(warnings, "photo-replace", item, "图片替换与剪贴画混合模式需要手工核对");
    if (!["clipart", "image", "static_image"].includes(String(l.type)))
      warn(warnings, "layer-type", item, "不支持的图层类型已转换为可编辑占位图片");
    return out;
  }
  if (type === "option") {
    const cat = layerCategory(r, l, inline);
    const selected =
      l.type === "form_element"
        ? cat?.options.find((o) => o.sourceId === id(l.default_value) || o.name === l.default_value)
        : optionFor(r, l.default_value, cat);
    property.base_option = {
      text: content,
      requiredOn: Boolean(l.required),
      priceOn: false,
      category: { value: cat?.id || null, valueDefault: selected?.id || null },
    };
    // A hidden source selector has an explicit valid source default; keep it
    // internal and permit only the matching visual branch, never a buyer form.
    if (
      l.visible === false &&
      !l.dependency &&
      selected &&
      [...sourceLayers.values()].some((other) => {
        const dep = sourceDependency(other.dependency);
        return dep.legacy && dep.rules.some((rule) => id(rule.element) === id(l.id));
      })
    )
      property.base_option.conditionFixed = true;
    if (!cat) warn(warnings, "option-category", item, "附加选项分类无法识别");
    if (
      l.visible === false &&
      [...sourceLayers.values()].some((other) =>
        sourceDependency(other.dependency).rules.some((rule) => id(rule.element) === id(l.id)),
      )
    )
      warn(
        warnings,
        "hidden-option-condition",
        item,
        "源选择项在公开商品中隐藏；依赖项也保持隐藏，避免显示源商品未开放的选项",
      );
    if (l.charge_enabled)
      warn(warnings, "option-pricing", item, "源附加收费未直接启用，需在本地核对");
    out.tools = {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      angle: 0,
      originX: "left",
      originY: "top",
    };
    return out;
  }
  if (type === "text" || type === "paragraph") {
    const meta = textSourceMetadata(l, (code, message) => warn(warnings, code, item, message));
    const { size, google, active } = meta.font;
    const request = googleFontRequest(l);
    const resolvedGoogle = request && googleFonts?.get(request.key);
    const verifiedGoogle =
      resolvedGoogle &&
      /^\/api\/customization\/google-font\/[a-f0-9]{64}$/.test(resolvedGoogle.fontUrl)
        ? resolvedGoogle
        : undefined;
    const wanted = label(meta.font.family, "Arial");
    const familyKey = (value: string) => value.toLowerCase().replace(/regular|normal|\s|-|_/g, "");
    const fontOptions = [...r.categories.values()]
      .filter((c) => c.type === "font_category")
      .flatMap((c) => c.options);
    const equivalent = fontOptions.filter(
      (o) => familyKey(o.name) === familyKey(wanted) && localAsset(o.rawUrl, assets),
    );
    const exactFont = google ? undefined : localAsset(active.url, assets);
    // An active Google declaration must never be replaced with a coincidentally
    // named vendor file, especially when that provider denied access.
    const matchingFont =
      exactFont ||
      (!google && equivalent.length === 1 ? localAsset(equivalent[0].rawUrl, assets) : undefined);
    const fontUrl = verifiedGoogle?.fontUrl || matchingFont;
    const fontFamily = verifiedGoogle
      ? verifiedGoogle.family + "_" + verifiedGoogle.variant
      : matchingFont
        ? wanted
        : "Arial";
    if (matchingFont && !exactFont)
      warn(
        warnings,
        "font-equivalent",
        item,
        "复用已取得的同名源字体选项，未再次请求拒绝访问的自定义字体文件",
      );

    const text = meta.text;
    if (!fontUrl && meta.font.family)
      warn(
        warnings,
        "font-placeholder",
        item,
        "使用 Arial 占位字体；原字体 " + label(meta.font.family, "未知字体", 60) + " 需核对授权",
      );
    const base = { text, option: 1, ...meta.base };
    const setting: Row = {
      option: l.editable ? 1 : 0,
      title: content,
      requiredOn: Boolean(l.required),
      layerDefaultEnable: l.form_visibility_value !== false,
      placeholder: label(l.form_placeholder, "Enter text"),
      inputLimit: number(l.max_length, 0, 0, 5000) || null,
      layerToggleOn: Boolean(l.form_visibility),
      inputColorChangeOn:
        l.text_color_enabled === true &&
        (l.color_option === undefined || l.color_option === "color_picker_option"),
      colorOption: 2,
      colorTitle: label(l.text_color_label, "Text color"),
      ...meta.setting,
    };
    if (
      l.text_color_enabled === true &&
      l.color_option !== undefined &&
      l.color_option !== "color_picker_option"
    )
      warn(
        warnings,
        "text-color-category",
        item,
        "来源文字颜色类别或自定义颜色模式未确认；保留固定颜色，未开放任意取色",
      );
    if (type === "paragraph" && meta.inputType !== 1)
      warn(
        warnings,
        "paragraph-input-mode",
        item,
        "原生段落仅支持多行文字输入；来源专用输入模式需手工核对",
      );
    const fontCat = r.categories.get(id(l.font_category));
    if (fontCat && fontCat.options.some((o) => Boolean(o.rawUrl && localAsset(o.rawUrl, assets)))) {
      setting.inputFontChangeOn = true;
      setting.fontSelectCategory = { value: fontCat.id, selectID: null };
      setting.fontTitle = label(l.font_category_label, "Font");
    } else if (fontCat) {
      setting.inputFontChangeOn = false;
      warn(warnings, "font-category", item, "字体选择类别已导入，等待有权使用的字体文件后启用");
    }
    if (type === "paragraph") {
      property.base_paragraph = {
        text,
        verticalAlign: l.align_vertical === "middle" ? "middle" : "top",
      };
      property.individuation_paragraph = setting;
    } else {
      property.base_text = base;
      property.individuation_text = {
        ...setting,
        inputType: meta.inputType,
        ...(meta.textDataFormat && { textDataFormat: meta.textDataFormat }),
        ...(meta.inputType === 3 && { inputLimit: null, priceOn: false }),
      };
    }
    const align = ["left", "center", "right"].includes(String(l.align)) ? l.align : "center";
    const width = number(
      l.width,
      Math.max(size * 3, size * Math.min(number(l.max_length, 12, 1, 60), 25) * 0.65),
      1,
      12000,
    );
    const height = number(l.height, size * 1.3, 1, 12000);
    out.tools = {
      ...geometry(l, width, height),
      // Single-line source text without box bounds stores its anchor point,
      // not a left box edge. Width is estimated for controls; it must not
      // shift the anchor during native position normalization.
      ...(type === "text" && l.width === undefined ? { originX: "center", originY: "center" } : {}),
      fontSize: size,
      fontFamily,
      fontType: verifiedGoogle ? 3 : matchingFont ? 2 : 1,
      ...(fontUrl ? { fontUrl } : {}),
      ...(google && meta.font.family
        ? {
            googleFontFamily: verifiedGoogle?.family || meta.font.family,
            ...(request
              ? {
                  googleFontVariant: verifiedGoogle?.variant || request.variant,
                }
              : {}),
          }
        : {}),
      text,
      textAlign: align,
      fill:
        typeof l.color === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(l.color)
          ? l.color.length === 7 &&
            typeof l.color_opacity === "string" &&
            /^[0-9a-f]{2}$/i.test(l.color_opacity) &&
            l.color_opacity.toUpperCase() !== "FF"
            ? l.color + l.color_opacity
            : l.color
          : "#111111",
      lineHeight: number(l.line_height, 1.2, 0.2, 10),
      strokeEnable: number(l.stroke_width) > 0,
      strokeWidth: number(l.stroke_width, 0, 0, 100),
      stroke:
        typeof l.stroke_color === "string" && /^#[0-9a-f]{3,8}$/i.test(l.stroke_color)
          ? l.stroke_color
          : "#000000",
      ...(l.curve_radius
        ? {
            curveEnable: true,
            curveRadius: number(l.curve_radius, 100, -24000, 24000),
          }
        : {}),
    };
    if (l.width === undefined || l.height === undefined)
      warn(warnings, "text-bounds", item, "公开配置缺少文字边界，已按字号和长度估算");
    return out;
  }
  warn(warnings, "layer-unsupported", item, "图层类型需手工补全");
  return out;
}

/** Buyer form rank is ascending in both storefront/editor; painter rank remains independent. */
function sourceFormOrder(globalPositions: unknown, templatePositionIds: string[]) {
  const available = new Set(templatePositionIds);
  const ordered = [
    ...new Set([
      ...list(globalPositions)
        .map(id)
        .filter((key) => available.has(key)),
      ...templatePositionIds,
    ]),
  ];
  return new Map(ordered.map((key, i) => [key, i + 1]));
}

export function importArtworks(
  state: State,
  config: RecordValue,
  warnings: TeeinblueImportWarning[],
  assets?: ReadonlyMap<string, string>,
  googleFonts?: ImportedGoogleFonts,
) {
  const r = importResources(state, config, warnings, assets),
    artworkIds = new Map<string, number>();
  for (const art of records(config.artworks)) {
    const aid = id(art.id);
    if (!aid || artworkIds.has(aid)) throw new DomainError("来源设计标识重复或无效");
    const width = number(art.width, 0, 0, 12000),
      height = number(art.height, 0, 0, 12000);
    if (width < 100 || height < 100 || !Number.isInteger(width) || !Number.isInteger(height))
      throw new DomainError("来源设计尺寸无效");
    const templates = records(art.data).map((t, i) => {
      const layers = records(t.layers),
        sourceLayers = new Map<string, RecordValue>(),
        ids = new Map<string, number>(),
        inline = new Map<string, Category>();
      for (const l of layers) {
        const key = id(l.id);
        if (!key || sourceLayers.has(key)) throw new DomainError("来源图层标识重复或无效");
        sourceLayers.set(key, l);
      }
      const ordered = [
        ...new Set([
          ...list(t.positions)
            .map(id)
            .filter((k) => sourceLayers.has(k)),
          ...sourceLayers.keys(),
        ]),
      ];
      const formOrder = sourceFormOrder(config.field_positions, ordered);
      // Source layers are in painting order (bottom to top); positions is
      // the buyer-field order, not the stacking order. Keep stable
      // ID allocation independent from both native stacking and form order.
      const painterOrder = new Map(layers.map((layer, index) => [id(layer.id), index + 1]));
      ordered.forEach((k, j) => ids.set(k, j + 1));
      for (const k of ordered) {
        const l = sourceLayers.get(k)!;
        if (l.type === "form_element")
          inline.set(k, addInlineOptions(state, r, l, warnings, "layer " + k));
      }
      const mapped = ordered.map((k) =>
        mapLayer(
          state,
          r,
          sourceLayers.get(k)!,
          "template " + id(t.id) + " layer " + k,
          sourceLayers,
          ids,
          inline,
          painterOrder.get(k)!,
          formOrder.get(k)!,
          warnings,
          assets,
          googleFonts,
        ),
      );
      // Break invalid cyclic parent chains explicitly rather than persist dangling references.
      for (const l of mapped) {
        const seen = new Set([l.id]);
        let parent = l.pid;
        while (parent) {
          if (seen.has(parent)) {
            l.pid = 0;
            warn(warnings, "layer-cycle", "layer " + l.id, "分组循环已解除");
            break;
          }
          seen.add(parent);
          parent = mapped.find((x) => x.id === parent)?.pid || 0;
        }
      }
      return {
        id: i + 1,
        tid: i + 1,
        name: label(t.name, "Template " + (i + 1)),
        sort: i + 1,
        layers: mapped,
        thumb_image: graphic(t.url, assets),
        thumb_image_url: graphic(t.url, assets),
      };
    });
    const settings = record(art.template_settings);
    const native = nativeResource(state, "custom_template", {
      name: label(art.name, "Imported design " + aid),
      width,
      high: height,
      style: "PNG-RGB",
      type: "1",
      status: "0",
      publish: false,
      preview_image: graphic(art.thumbnail, assets),
      thumb_image: graphic(art.thumbnail, assets),
      templates,
      plan_config: {
        type: templates.length > 1 ? 0 : 1,
        title: label(settings.label, "Choose template"),
        placeholder: "Choose template",
      },
    });
    artworkIds.set(aid, native);
  }
  registerImportedFonts(state, r.categoryIds, [...artworkIds.values()]);
  return { artworkIds, categoryIds: r.categoryIds };
}

/** Rebuild only references against the IDs allocated by the original import.
 * No new categories, options, designs or other records are created. */
function rebuildResources(
  state: State,
  config: RecordValue,
  categoryIds: number[],
  warnings: TeeinblueImportWarning[],
) {
  const r: Resources = {
    categories: new Map(),
    options: new Map(),
    paths: new Map(),
    categoryIds: [...categoryIds],
  };
  const inline = new Map<string, Category>(),
    pending = new Map<string, RecordValue>();
  let next = 0;
  for (const c of records(config.clipart_categories)) {
    const key = id(c.id);
    if (key && !pending.has(key) && Object.hasOwn(categoryTable, String(c.type)))
      pending.set(key, c);
  }
  const load = (key: string, c: RecordValue, parent: number) => {
    const nid = categoryIds[next++],
      kind = String(c.type);
    const stored = state.records[categoryTable[kind]]?.find((v) => v.id === nid);
    if (!stored) {
      warn(warnings, "repair-category", "category " + key, "原导入分类不存在，未创建重复分类");
      return;
    }
    const cat: Category = {
      id: nid,
      parentId: Number(stored.pid || parent || 0),
      type: kind,
      options: [],
    };
    r.categories.set(key, cat);
    const options = (state.records.custom_resource_relation || []).filter(
      (x) => Number(x.relation_id) === nid,
    );
    for (const [i, o] of records(c.options).entries()) {
      const sourceId = id(o.id),
        name = label(o.name, "Option " + (i + 1));
      if (!sourceId || r.options.has(sourceId)) continue;
      const matches = options.filter((x) => x.name === name);
      const row =
        matches.length === 1 ? matches[0] : matches.find((x) => Number(x.order) === i + 1);
      if (!row) {
        warn(
          warnings,
          "repair-option",
          "category " + key + " option " + sourceId,
          "原选项已删除或更名，未覆盖本地编辑",
        );
        continue;
      }
      const ref: Option = {
        id: Number(row.id),
        categoryId: nid,
        name,
        sourceId,
        rawUrl:
          typeof o.url === "string" && o.url
            ? o.url
            : typeof o.thumbnail === "string"
              ? o.thumbnail
              : "",
        rawThumbnail: typeof o.thumbnail === "string" ? o.thumbnail : "",
      };
      cat.options.push(ref);
      r.options.set(sourceId, ref);
      registerOptionPath(r, ref, ref.rawUrl);
      registerOptionPath(r, ref, ref.rawThumbnail);
    }
  };
  while (pending.size) {
    let progress = false;
    for (const [key, c] of pending) {
      const parent = id(c.parent_id);
      if (parent && pending.has(parent)) continue;
      load(key, c, r.categories.get(parent)?.id || 0);
      pending.delete(key);
      progress = true;
    }
    if (!progress) {
      for (const [key, c] of pending) load(key, c, 0);
      pending.clear();
    }
  }
  for (const art of records(config.artworks))
    for (const t of records(art.data)) {
      const ls = new Map(records(t.layers).map((l) => [id(l.id), l]));
      const ordered = [
        ...new Set([
          ...list(t.positions)
            .map(id)
            .filter((k) => ls.has(k)),
          ...ls.keys(),
        ]),
      ];
      for (const key of ordered) {
        const l = ls.get(key)!;
        if (l.type !== "form_element") continue;
        const nid = categoryIds[next++],
          stored = state.records.custom_additional_options?.find((v) => v.id === nid);
        if (!stored) continue;
        const cat: Category = {
          id: nid,
          parentId: 0,
          type: "additional_option",
          options: [],
        };
        const options = (state.records.custom_resource_relation || []).filter(
          (v) => Number(v.relation_id) === nid,
        );
        for (const [i, o] of records(l.options).entries()) {
          const name = label(o.name, "Option " + (i + 1));
          const row = options.find((v) => v.name === name && Number(v.order) === i + 1);
          if (row)
            cat.options.push({
              id: Number(row.id),
              categoryId: nid,
              name,
              sourceId: id(o.id) || "opt-" + i,
              rawUrl: "",
            });
        }
        inline.set(key, cat);
      }
    }
  return { r, inline };
}
const isMissing = (value: unknown) => !value || value === PLACEHOLDER;
export function reuseImportedAssets(
  state: State,
  config: RecordValue,
  categoryIds: number[],
  warnings: TeeinblueImportWarning[],
) {
  const { r } = rebuildResources(state, config, categoryIds, warnings),
    assetUrls = new Map<string, string>();
  const rows = state.records.custom_resource_relation || [];
  const mediaKeys = new Set((state.records.media || []).map((v) => String(v.key)));
  const add = (raw: string | undefined, local: unknown) => {
    if (
      raw &&
      typeof local === "string" &&
      /^\/api\/customization\/media\/[a-f0-9-]{32,128}$/i.test(local) &&
      mediaKeys.has(local.split("/").at(-1) || "")
    )
      assetUrls.set(raw, local);
  };
  for (const option of r.options.values()) {
    const row = rows.find((v) => v.id === option.id);
    if (!row) continue;
    add(option.rawUrl, row.image_url || row.image);
    add(option.rawThumbnail, row.thumb_image_url || row.thumb_image);
  }
  return assetUrls;
}

export function repairImportedArtworks(
  state: State,
  config: RecordValue,
  result: { artworkIds: number[]; categoryIds: number[] },
  originalUpdatedAt: string,
  warnings: TeeinblueImportWarning[],
  assets: ReadonlyMap<string, string>,
  googleFonts?: ImportedGoogleFonts,
) {
  const { r, inline } = rebuildResources(state, config, result.categoryIds, warnings);
  const optionRows = state.records.custom_resource_relation || [];
  let optionFixed = 0,
    layersFixed = 0,
    fontsFixed = 0,
    conditionFixed = 0;
  for (const ref of r.options.values()) {
    const row = optionRows.find((v) => v.id === ref.id);
    if (!row) continue;
    const original = localAsset(ref.rawUrl, assets),
      thumb = localAsset(ref.rawThumbnail, assets) || original;
    if (original && isMissing(row.image_url || row.image)) {
      row.image = original;
      row.image_url = original;
      optionFixed++;
    }
    if (thumb && isMissing(row.thumb_image_url || row.thumb_image) && row.type !== "font") {
      row.thumb_image = thumb;
      row.thumb_image_url = thumb;
    }
  }
  for (const [ai, art] of records(config.artworks).entries()) {
    const targetId = result.artworkIds[ai];
    const target = state.records.custom_template?.find((v) => v.id === targetId);
    if (!target || target.status !== "0" || target.publish) {
      warn(warnings, "repair-artwork", "artwork " + targetId, "原设计不存在或已发布，未修改");
      continue;
    }
    const untouched =
      Number(target.updatetime || 0) <= Math.floor(Date.parse(originalUpdatedAt) / 1000) + 1;
    if (!untouched)
      warn(
        warnings,
        "repair-edited",
        "artwork " + targetId,
        "已检测到本地编辑，仅修复仍为占位的图片/字体，不覆盖条件和位置",
      );
    const thumb = localAsset(art.thumbnail, assets);
    if (thumb && isMissing(target.preview_image)) {
      target.preview_image = thumb;
      target.thumb_image = thumb;
    }
    for (const [ti, t] of records(art.data).entries()) {
      const native: Row | undefined = (target.templates || []).find(
        (x: Row) => x.tid === ti + 1 || x.id === ti + 1,
      );
      if (!native) continue;
      const sourceLayers = new Map(records(t.layers).map((l) => [id(l.id), l]));
      const ordered = [
        ...new Set([
          ...list(t.positions)
            .map(id)
            .filter((k) => sourceLayers.has(k)),
          ...sourceLayers.keys(),
        ]),
      ];
      const formOrder = sourceFormOrder(config.field_positions, ordered);
      const ids = new Map(ordered.map((key, j) => [key, j + 1]));
      const painterOrder = new Map(
        records(t.layers).map((layer, index) => [id(layer.id), index + 1]),
      );
      const templateThumb = localAsset(t.url, assets);
      if (templateThumb && isMissing(native.thumb_image_url || native.thumb_image)) {
        native.thumb_image = templateThumb;
        native.thumb_image_url = templateThumb;
      }
      for (const key of ordered) {
        const source = sourceLayers.get(key)!,
          expect = mapLayer(
            state,
            r,
            source,
            "repair layer " + key,
            sourceLayers,
            ids,
            inline,
            painterOrder.get(key)!,
            formOrder.get(key)!,
            warnings,
            assets,
            googleFonts,
          );
        const layer: Row | undefined = (native.layers || []).find(
          (x: Row) => x.layer_id === expect.layer_id && x.type === expect.type,
        );
        if (!layer || (!untouched && layer.title !== expect.title)) continue;
        if (layer.type === "image" && !layer.property?.imageUpload)
          layer.property.imageUpload = expect.property.imageUpload;
        if (layer.type === "image" && isMissing(layer.url) && expect.url !== PLACEHOLDER) {
          layer.url = expect.url;
          layersFixed++;
        }
        if (
          ["text", "paragraph"].includes(layer.type) &&
          !layer.tools?.fontUrl &&
          expect.tools.fontUrl &&
          (!layer.tools?.fontFamily || layer.tools.fontFamily === "Arial")
        ) {
          Object.assign(layer.tools, {
            fontUrl: expect.tools.fontUrl,
            fontFamily: expect.tools.fontFamily,
            fontType: expect.tools.fontType,
            ...(expect.tools.fontType === 3
              ? {
                  googleFontFamily: expect.tools.googleFontFamily,
                  googleFontVariant: expect.tools.googleFontVariant,
                }
              : {}),
          });
          fontsFixed++;
        }
        if (untouched) {
          // The original importer accidentally used buyer-field order for
          // stacking. Restore painter order for untouched drafts only.
          layer.index_layer = expect.index_layer;
          layer.index_preview = expect.index_preview;
          if (
            layer.type === "text" &&
            source.width === undefined &&
            layer.tools.originX === "left" &&
            layer.tools.left === expect.tools.left &&
            layer.tools.top === expect.tools.top
          ) {
            // Only the untouched import anchor changes, never its
            // coordinates or an explicit source text box.
            layer.tools.originX = expect.tools.originX;
            layer.tools.originY = expect.tools.originY;
          }
          // Repair source dependency and selector remapping only within the
          // untouched originally imported draft; preserve unrelated geometry.
          const before = JSON.stringify(layer.property?.condition);
          if (expect.property.condition) layer.property.condition = expect.property.condition;
          else delete layer.property.condition;
          if (before !== JSON.stringify(layer.property?.condition)) conditionFixed++;
          if (source.dependency) layer.visible = expect.visible;
          if (
            expect.property.individuation_image?.renderToCanvas === false &&
            source.visible === false
          ) {
            layer.visible = true;
            layer.tools.opacity = 0;
            layer.property.individuation_image ??= {};
            layer.property.individuation_image.renderToCanvas = false;
          }

          for (const field of ["clipart", "clipartGroup", "base_option", "anotherLayer"])
            if (expect.property[field]) layer.property[field] = expect.property[field];
          for (const field of ["individuation_text", "individuation_paragraph"]) {
            const x = expect.property[field];
            if (x && layer.property[field]) {
              for (const setting of [
                "inputFontChangeOn",
                "fontSelectCategory",
                "fontTitle",
                "inputType",
                "textDataFormat",
                "inputLimit",
                "numberMin",
                "numberMax",
                "inputParse",
                "allowEmoji",
                "frontText",
                "suffixText",
                "presuffixAuto",
                "remark",
                "placeholder",
                "layerDefaultEnable",
                "priceOn",
              ])
                if (x[setting] !== undefined) layer.property[field][setting] = x[setting];
            }
          }
          if (layer.type === "text" || layer.type === "paragraph") {
            const baseKey = layer.type === "text" ? "base_text" : "base_paragraph";
            const oldDefault = source.editable ? label(source.form_label, "Text", 80) : "Text";
            if (layer.property[baseKey]?.text === oldDefault && layer.tools.text === oldDefault) {
              layer.property[baseKey].text = expect.property[baseKey].text;
              layer.tools.text = expect.tools.text;
            }
          }
          if (expect.tools.grouped_reposition)
            layer.tools.grouped_reposition = expect.tools.grouped_reposition;
          if (expect.tools.clipart_reposition)
            layer.tools.clipart_reposition = expect.tools.clipart_reposition;
        }
      }
    }
    target.updatetime = Math.floor(Date.now() / 1000);
    target.updatetime_text = new Date().toISOString().slice(0, 19).replace("T", " ");
  }
  registerImportedFonts(state, result.categoryIds, result.artworkIds);
  return { optionFixed, layersFixed, fontsFixed, conditionFixed };
}
