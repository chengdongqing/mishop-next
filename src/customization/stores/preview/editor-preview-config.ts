import type { IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import lodash from "lodash";
const { cloneDeep } = lodash;

const labelKeys = new Set([
  "title",
  "fontTitle",
  "materialTitle",
  "colorTitle",
  "styleTitle",
  "text",
]);
/** Only title-bearing form fields have a safe synchronous label-only update. */
export function changedLabelPaths(before: IArtworkLayer, after: IArtworkLayer): string[][] | null {
  const paths: string[][] = [];
  const visit = (a: unknown, b: unknown, path: string[]): boolean => {
    if (Object.is(a, b)) return true;
    if (
      path.length === 3 &&
      path[0] === "property" &&
      labelKeys.has(path[2]) &&
      (path[2] !== "text" || ["base_option", "base_product"].includes(path[1])) &&
      ["string", "undefined"].includes(typeof a) &&
      ["string", "undefined"].includes(typeof b)
    ) {
      paths.push(path);
      return true;
    }
    if (
      path.length >= 3 ||
      !a ||
      !b ||
      typeof a !== "object" ||
      typeof b !== "object" ||
      Array.isArray(a) ||
      Array.isArray(b)
    )
      return false;
    const ar = a as Record<string, unknown>,
      br = b as Record<string, unknown>;
    return [...new Set([...Object.keys(ar), ...Object.keys(br)])].every((k) =>
      visit(ar[k], br[k], [...path, k]),
    );
  };
  return visit(before, after, []) ? paths : null;
}

function labelFor(group: IFormGroup): string {
  const { layer } = group;
  const p = layer.property;
  const child = group.children.find((item) => item.type !== "switch");
  if (group.depKey) {
    const cfg =
      layer.type === "text"
        ? p.individuation_text
        : layer.type === "paragraph"
          ? p.individuation_paragraph
          : layer.type === "calendar"
            ? p.calendar
            : p.neon;
    if (child?.key.endsWith("_material"))
      return p.individuation_text?.materialTitle || "Material finish";
    if (child?.key.endsWith("_font")) return cfg?.fontTitle || "Select a Font";
    if (child?.key.endsWith("_color")) return cfg?.colorTitle || "Select a Color";
    if (child?.key.endsWith("_map_styles")) return p.map?.styleTitle || "Select map style";
    return group.label || layer.title;
  }
  let title: string | undefined;
  switch (layer.type) {
    case "image":
      title = (
        {
          1: p.clipart?.title,
          2: p.clipartGroup?.title,
          3: p.imageUpload?.title,
          5: p.map?.title,
          6: p.imageText?.title,
        } as Record<number, string | undefined>
      )[p.individuation_image?.option ?? 0];
      break;
    case "text":
      title = p.individuation_text?.title;
      break;
    case "paragraph":
      title = p.individuation_paragraph?.title;
      break;
    case "calendar":
      title = p.calendar?.title;
      break;
    case "neon":
      title = p.neon?.title;
      break;
    case "music":
      title = p.individuation_music?.title;
      break;
    case "color":
      title = p.base_color?.title;
      break;
    case "option":
      title = p.base_option?.text;
      break;
    case "product":
      title = p.base_product?.text;
      break;
  }
  return title || layer.title;
}

/** Preserve all live buyer values/callbacks and patch only affected labels. */
export function patchPreviewLabels(
  layer: IArtworkLayer,
  source: IArtworkLayer,
  groups: IFormGroup[],
  paths: string[][],
) {
  for (const [, config, key] of paths) {
    const target = layer.property as Record<string, Record<string, unknown>>;
    const fresh = source.property as Record<string, Record<string, unknown>>;
    if (!target[config]) target[config] = {};
    if (fresh[config]?.[key] === undefined) delete target[config][key];
    else target[config][key] = fresh[config][key];
  }
  const affected = groups.filter((group) => group.layer.id === layer.id);
  for (const group of affected) {
    const old = group.label;
    const label = labelFor(group);
    if (old === label) continue;
    group.label = label;
    for (const item of group.children) {
      if (item.switch?.label && old && item.switch.label.endsWith("(" + old + ")"))
        item.switch.label = item.switch.label.slice(0, -old.length - 2) + "(" + label + ")";
    }
  }
  return affected;
}

/** Shared and multiple-control callbacks capture their participating layer IDs.
 * Rebuild precisely that connected component when topology or configuration changes. */
export function expandPreviewDependencies(ids: Set<number>, layers: readonly IArtworkLayer[]) {
  let changed = true;
  while (changed) {
    changed = false;
    const selected = layers.filter((layer) => ids.has(layer.id));
    const selectedIds = new Set(selected.map((layer) => layer.layer_id));
    const targets = new Set(
      selected.map((layer) => layer.property.anotherLayer?.layer).filter(Boolean),
    );
    const multiple = new Set(
      selected.flatMap((layer) => (layer.multiple_control || []).map((c) => c.group_id)),
    );
    for (const layer of layers) {
      if (ids.has(layer.id)) continue;
      if (
        targets.has(layer.layer_id) ||
        selectedIds.has(layer.property.anotherLayer?.layer ?? -1) ||
        layer.multiple_control?.some((c) => multiple.has(c.group_id))
      ) {
        ids.add(layer.id);
        changed = true;
      }
    }
  }
  return ids;
}

/** Apply only editor changes to a detached buyer layer, preserving derived and
 * chosen runtime values for fields that haven't changed in the design. */
export function mergePreviewConfig(
  before: IArtworkLayer,
  after: IArtworkLayer,
  detached: IArtworkLayer,
): IArtworkLayer {
  const merge = (a: unknown, b: unknown, runtime: unknown): unknown => {
    if (Object.is(a, b)) return cloneDeep(runtime);
    if (
      !a ||
      !b ||
      typeof a !== "object" ||
      typeof b !== "object" ||
      Array.isArray(a) ||
      Array.isArray(b)
    )
      return cloneDeep(b);
    const ar = a as Record<string, unknown>,
      br = b as Record<string, unknown>;
    const result = {
      ...(runtime && typeof runtime === "object" ? runtime : {}),
    } as Record<string, unknown>;
    for (const key of new Set([...Object.keys(ar), ...Object.keys(br)])) {
      if (!Object.hasOwn(br, key)) {
        delete result[key];
        continue;
      }
      result[key] = merge(ar[key], br[key], result[key]);
    }
    return result;
  };
  return merge(before, after, detached) as IArtworkLayer;
}
export function isConditionOnlyChange(before: IArtworkLayer, after: IArtworkLayer) {
  return (
    Object.keys({ ...before, ...after }).every(
      (key) =>
        key === "property" ||
        before[key as keyof IArtworkLayer] === after[key as keyof IArtworkLayer],
    ) &&
    Object.keys({ ...before.property, ...after.property }).every(
      (key) =>
        key === "condition" ||
        before.property[key as keyof typeof before.property] ===
          after.property[key as keyof typeof after.property],
    )
  );
}

/** Resource caches are structurally shared by the editor store. Rebuild only
 * layers whose configured category/option references intersect changed IDs. */
export function changedResourceIds(
  before: readonly { id: number; pid?: number }[] = [],
  after: readonly { id: number; pid?: number }[] = [],
) {
  const old = new Map(before.map((x) => [x.id, x]));
  const ids = new Set<number>();
  for (const value of after) {
    const prior = old.get(value.id);
    if (prior !== value) {
      ids.add(value.id);
      if (value.pid) ids.add(value.pid);
      if (prior?.pid) ids.add(prior.pid);
    }
    old.delete(value.id);
  }
  for (const value of old.values()) {
    ids.add(value.id);
    if (value.pid) ids.add(value.pid);
  }
  return ids;
}
export function usesChangedResource(layer: IArtworkLayer, ids: ReadonlySet<number>) {
  const visit = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(visit);
    if (value && typeof value === "object") return Object.values(value).some(visit);
    return (
      (typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))) &&
      ids.has(Number(value))
    );
  };
  return ids.size > 0 && visit(layer.property);
}
