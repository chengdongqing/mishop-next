import "server-only";
import { surfaceRanges, textureSlots, texturePatterns } from "material-lattice";
import { accessState } from "@pod/server/store";
import { rows, DomainError } from "@pod/server/domain";
import {
  object,
  keys,
  integer,
  string,
  enumValue,
  invalid,
  list,
  bool,
  localMediaUrl,
} from "@pod/server/api/validation";
import {
  material,
  finishes,
  type Material,
  type MaterialCategoryInput,
} from "@pod/utils/artwork/material";
import type { IResourceCategory } from "@pod/types/resource";
import type { State, Row } from "@pod/server/seed";

const table = "custom_material_category",
  relation = "custom_resource_relation";
const collections = [table, relation, "media"] as const;
const category = (state: State, row: Row): IResourceCategory =>
  ({
    ...row,
    category_type: "material_category",
    type: row.type,
    children: [],
    isLeaf: true,
    thumb_image: "",
    thumb_image_url: "",
    list: rows(state, relation)
      .filter((item) => item.relation_id === row.id && item.type === "material")
      .sort((a, b) => a.order - b.order),
  }) as unknown as IResourceCategory;
function input(raw: unknown): MaterialCategoryInput {
  const b = object(raw);
  keys(b, ["id", "name", "type", "showThumbnails", "items"]);
  const items = list(b.items, "items", 100, (value, field) => {
    const item = object(value, field);
    keys(item, ["id", "name", "material"], field);
    const m = object(item.material, field + ".material");
    keys(
      m,
      [
        "finish",
        "color",
        "intensity",
        "depth",
        "roughness",
        "texture",
        "lighting",
        "metallic",
        "iridescence",
        "surface",
      ],
      field + ".material",
    );
    enumValue(m.finish, field + ".finish", finishes);
    if (typeof m.color !== "string" || !/^#[0-9a-f]{6}$/i.test(m.color))
      invalid(field + ".color", "无效颜色");
    for (const key of ["intensity", "depth", "roughness", "texture"]) {
      const v = m[key];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < (key === "depth" && m.finish === "custom" ? -100 : 0) ||
        v > 100
      )
        invalid(field + "." + key, "无效参数");
    }
    for (const key of ["metallic", "iridescence"]) {
      const v = m[key];
      if (
        v !== undefined &&
        (m.finish !== "custom" || typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100)
      )
        invalid(field + "." + key, "无效参数");
    }
    if (m.surface !== undefined) {
      if (m.finish !== "custom") invalid(field + ".surface", "高级光学参数仅适用于自由材质");
      const surface = object(m.surface, field + ".surface");
      keys(
        surface,
        [...Object.keys(surfaceRanges), "pattern", "emissionColor", "maps"],
        field + ".surface",
      );
      for (const [key, [min, max]] of Object.entries(surfaceRanges)) {
        const v = surface[key];
        if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max))
          invalid(field + ".surface." + key, "无效材质参数");
      }
      if (surface.pattern !== undefined)
        enumValue(surface.pattern, field + ".surface.pattern", texturePatterns);
      if (
        surface.emissionColor !== undefined &&
        (typeof surface.emissionColor !== "string" ||
          !/^#[0-9a-f]{6}$/i.test(surface.emissionColor))
      )
        invalid(field + ".surface.emissionColor", "无效颜色");
      if (surface.maps !== undefined) {
        const maps = object(surface.maps, field + ".surface.maps");
        keys(maps, textureSlots, field + ".surface.maps");
        for (const [key, ref] of Object.entries(maps))
          localMediaUrl(ref, field + ".surface.maps." + key);
      }
    }
    if (m.lighting !== undefined) {
      const light = object(m.lighting, field + ".lighting");
      keys(light, ["angle", "power", "elevation"], field + ".lighting");
      for (const [key, max] of [
        ["angle", 360],
        ["power", 100],
        ["elevation", 90],
      ] as const) {
        const v = light[key];
        if (key === "elevation" && v === undefined) continue;
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max)
          invalid(field + ".lighting." + key, "无效光照");
      }
    }
    return {
      ...(item.id === undefined ? {} : { id: integer(item.id, field + ".id") }),
      name: string(item.name, field + ".name", 80).trim(),
      material: material(m as Material)!,
    };
  });
  if (new Set(items.map((x) => x.name)).size !== items.length) invalid("items", "工艺名称不能重复");
  if (
    new Set(items.flatMap((x) => (x.id === undefined ? [] : [x.id]))).size !==
    items.filter((x) => x.id !== undefined).length
  )
    invalid("items", "工艺编号不能重复");
  return {
    ...(b.id === undefined ? {} : { id: integer(b.id, "id") }),
    name: string(b.name, "name", 80).trim(),
    type: enumValue(b.type, "type", ["1", "2", "3"] as const),
    showThumbnails: bool(b.showThumbnails, "showThumbnails"),
    items,
  };
}
export async function listMaterialCategories() {
  return accessState(
    false,
    (state) => rows(state, table).map((row) => category(state, row)),
    collections,
  );
}
export function saveMaterialCategoryInState(state: State, raw: unknown) {
  const b = input(raw);
  // Assets uploaded for material maps are authorized admin image resources only.
  for (const item of b.items)
    for (const url of Object.values(item.material.surface?.maps ?? {})) {
      const key = url?.split("/").at(-1);
      const media = rows(state, "media").find(
        (m) =>
          m.key === key &&
          m.upload_scope !== "storefront" &&
          ["image/png", "image/jpeg", "image/webp"].includes(m.mime),
      );
      const existing = rows(state, relation).some(
        (r) =>
          r.type === "material" &&
          r.id === item.id &&
          Object.values(r.material?.surface?.maps ?? {}).includes(url),
      );
      if (!media && !existing) throw new DomainError("材质贴图不存在或不是可用的图片资源");
    }
  const cats = rows(state, table),
    items = rows(state, relation);
  const previous = b.id === undefined ? undefined : cats.find((row) => row.id === b.id);
  if (b.id !== undefined && !previous) throw new DomainError("工艺类别不存在");
  if (cats.some((row) => row.name === b.name && row.id !== b.id))
    throw new DomainError("工艺类别名称已存在");
  const id = previous?.id ?? state.nextId++;
  const old = items.filter((row) => row.relation_id === id && row.type === "material");
  if (b.items.some((item) => item.id !== undefined && !old.some((row) => row.id === item.id)))
    throw new DomainError("无效的工艺资源");
  const keep = new Set(b.items.flatMap((item) => (item.id === undefined ? [] : [item.id])));
  // Referenced defaults may not be removed from a draft until changed.
  if (old.some((x) => !keep.has(x.id))) {
    const removed = new Set(old.filter((x) => !keep.has(x.id)).map((x) => x.id));
    if (hasReference(state, id, removed))
      throw new DomainError("该工艺正在被设计用作默认选项，请先调整设计");
  }
  const row = {
    ...previous,
    id,
    name: b.name,
    pid: 0,
    type: b.type,
    json: {
      switch: true,
      placeholder: "",
      ...previous?.json,
      showThumbnails: b.showThumbnails ? "1" : "0",
    },
    updatetime: Math.floor(Date.now() / 1000),
  };
  if (previous) Object.assign(previous, row);
  else cats.push(row);
  state.records[relation] = items.filter((x) => x.relation_id !== id || x.type !== "material");
  for (const [index, item] of b.items.entries())
    state.records[relation].push({
      ...old.find((row) => row.id === item.id),
      id: item.id ?? state.nextId++,
      relation_id: id,
      type: "material",
      name: item.name,
      order: index + 1,
      material: item.material,
    });
  return category(state, row);
}
function hasReference(state: State, id: number, removed?: Set<number>) {
  return (state.records.custom_template ?? []).some((art) =>
    [
      ...(Array.isArray(art.templates) ? art.templates : []),
      ...(Array.isArray(art.simple_templates) ? art.simple_templates : []),
    ].some((t: Row) =>
      (Array.isArray(t.layers) ? t.layers : []).some((layer: Row) => {
        return [
          layer.property?.individuation_text?.materialSelectCategory,
          layer.property?.materialSelectCategory,
        ].some((cfg) => cfg?.value === id && (!removed || removed.has(cfg.selectID)));
      }),
    ),
  );
}
export async function saveMaterialCategory(raw: MaterialCategoryInput) {
  return accessState(true, (state) => saveMaterialCategoryInState(state, raw), [
    ...collections,
    "custom_template",
  ]);
}
export async function deleteMaterialCategory(idRaw: number) {
  const id = integer(idRaw, "id");
  return accessState(
    true,
    (state) => {
      if (hasReference(state, id)) throw new DomainError("该工艺类别正在被设计使用");
      state.records[table] = rows(state, table).filter((row) => row.id !== id);
      state.records[relation] = rows(state, relation).filter(
        (row) => row.relation_id !== id || row.type !== "material",
      );
      return { deleted: true };
    },
    [...collections, "custom_template"],
  );
}

function currentDraft(state: State, categoryId: number): MaterialCategoryInput {
  const row = rows(state, table).find((row) => row.id === categoryId);
  if (!row) throw new DomainError("材质类别不存在");
  const c = category(state, row);
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    showThumbnails: c.json?.showThumbnails !== "0",
    items: c.list.map((item) => ({ id: item.id, name: item.name, material: item.material! })),
  };
}
export async function saveMaterialOption(
  categoryId: number,
  raw: { id?: number; name: string; material: Material },
) {
  return accessState(
    true,
    (state) => {
      const d = currentDraft(state, integer(categoryId, "categoryId")),
        item = object(raw);
      const id = item.id === undefined ? undefined : integer(item.id, "id");
      if (id !== undefined && !d.items.some((x) => x.id === id))
        throw new DomainError("材质资源不存在");
      const next = {
        ...(id === undefined ? {} : { id }),
        name: item.name,
        material: item.material,
      };
      return saveMaterialCategoryInState(state, {
        ...d,
        items: id === undefined ? [...d.items, next] : d.items.map((x) => (x.id === id ? next : x)),
      });
    },
    [...collections, "custom_template"],
  );
}
export async function removeMaterialOption(categoryId: number, idRaw: number) {
  return accessState(
    true,
    (state) => {
      const d = currentDraft(state, integer(categoryId, "categoryId")),
        id = integer(idRaw, "id");
      if (!d.items.some((x) => x.id === id)) throw new DomainError("材质资源不存在");
      return saveMaterialCategoryInState(state, {
        ...d,
        items: d.items.filter((x) => x.id !== id),
      });
    },
    [...collections, "custom_template"],
  );
}
