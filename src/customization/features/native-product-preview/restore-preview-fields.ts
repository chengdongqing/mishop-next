import type { IFormGroup, IFormItem } from "@pod/types/preview";
import cloneDeep from "lodash/cloneDeep";
import isEqual from "lodash/isEqual";

/** Preserve only merchant-entered preview values on the same field identity.
 * Updated/removed controls use their new defaults. Re-run the existing builder
 * callbacks so the actual SVG, conditions and form remain in agreement. */
export async function restoreCompatiblePreviewFields(
  before: IFormGroup[],
  after: IFormGroup[],
  isCurrent = () => true,
) {
  const changed = new Set<string>();
  for (const previous of before) {
    const group = after.find((candidate) => candidate.key === previous.key);
    if (!group || group.layer.type !== previous.layer.type) continue;
    const cached = previous.layer.__cached_form_items;
    if (!cached) continue;
    for (const old of previous.children) {
      if (!isCurrent()) return changed;
      if (!Object.hasOwn(cached, old.key)) continue;
      const item = group.children.find((candidate) => candidate.key === old.key);
      if (!item || !compatible(old, item)) continue;
      const value = cloneDeep(old.value);
      const argument = resolveArgument(item, value);
      if (!argument.ok) continue;
      const original = item.value;
      try {
        item.value = value;
        await item.updateLayer(argument.value);
        if (!isCurrent()) return changed;
        group.layer.__cached_form_items ??= {};
        group.layer.__cached_form_items[item.key] = value;
        changed.add(group.key);
      } catch {
        item.value = original;
        const initial = resolveArgument(item, original);
        if (isCurrent() && initial.ok) {
          try {
            await item.updateLayer(initial.value);
          } catch {
            /* keep the new field default */
          }
        }
      }
    }
  }
  return changed;
}

function compatible(old: IFormItem, item: IFormItem) {
  if (
    old.type !== item.type ||
    !isEqual(old.input, item.input) ||
    !isEqual(old.upload, item.upload)
  )
    return false;
  if (Boolean(old.select) !== Boolean(item.select)) return false;
  if (old.select && item.select) {
    const { options: _old, ...oldSettings } = old.select;
    const { options: _new, ...settings } = item.select;
    if (!isEqual(oldSettings, settings)) return false;
  }
  return true;
}
function resolveArgument(item: IFormItem, value: unknown): { ok: boolean; value: unknown } {
  if (!item.select) return { ok: true, value };
  const selected = item.select.options.find((option) => option.id === value);
  if (selected) return { ok: true, value: selected };
  return { ok: value == null && Boolean(item.select.allowUnselect), value: undefined };
}
