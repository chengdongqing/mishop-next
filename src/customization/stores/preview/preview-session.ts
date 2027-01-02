import type { IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup, IFormItem } from "@pod/types/preview";
import lodash from "lodash";
const { cloneDeep, isEqual } = lodash;

/**
 * Detached buyer form objects remain mutable because layer form builders own
 * imperative update callbacks. React subscribes to committed session snapshots
 * rather than a deep reactive proxy that broadcasts every intermediate write.
 */
type SessionFilters = (
  layers: IArtworkLayer[],
  groups: IFormGroup[],
) => { visibleGroups: IFormGroup[]; visibleLayers: IArtworkLayer[] };

function itemData(group: IFormGroup, item: IFormItem) {
  return {
    type: item.type,
    value: item.value,
    appliedValue: item.appliedValue,
    childrenValue: item.childrenValue,
    childrenOptions: item.childrenOptions,
    select: item.select,
    placeholder: item.placeholder,
    label: item.label,
    input: item.input,
    upload: item.upload,
    switch: item.switch,
    visible:
      item.type === "switch" ||
      group.children.find((child) => child.type === "switch")?.value !== false,
    layer: ["imageUpload", "locationPicker", "songSelect"].includes(item.type)
      ? group.layer
      : undefined,
  };
}

function fieldData(group: IFormGroup) {
  // Group shell renders only for label/required/line count changes; individual
  // controls subscribe to their own current item state.
  return {
    label: group.label,
    extra: group.extra,
    required: group.required,
    selectable: group.layer.selectable,
    paragraph: group.layer.type === "paragraph" ? group.children[0]?.value : undefined,
    switchValue: group.children.find((item) => item.type === "switch")?.value,
    children: group.children.map((item) => item.key),
  };
}

function pricingData(groups: IFormGroup[]) {
  return groups
    .filter(
      ({ layer }) =>
        (layer.type === "text" && layer.property.individuation_text?.priceOn) ||
        (layer.type === "option" && layer.property.base_option?.priceOn) ||
        (layer.type === "neon" && layer.property.neon?.priceOn) ||
        layer.type === "product",
    )
    .map((group) => ({
      key: group.key,
      values: group.children.map((item) => ({
        value: item.value,
        options: group.layer.type === "product" ? item.select?.options : undefined,
      })),
      pricing: [
        group.layer.property.individuation_text,
        group.layer.property.base_option,
        group.layer.property.neon,
      ],
    }));
}

/** Compare the artwork's actual appearance, not editor/form metadata.
 * Condition visibility is reconciled independently below. */
function renderData(layer: IArtworkLayer) {
  const { property, __cached_form_items, __upload_error, ...shape } = layer;
  const metadata = new Set([
    "title",
    "fontTitle",
    "colorTitle",
    "styleTitle",
    "placeholder",
    "requiredOn",
    "required",
    "remark",
    "uploadRemark",
    "priceOn",
    "uploadStyle",
  ]);
  const visual = Object.fromEntries(
    Object.entries(property || {})
      .filter(([key]) => key !== "condition")
      .map(([key, value]) => [
        key,
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).filter(([field]) => !metadata.has(field)))
          : value,
      ]),
  );
  return { ...shape, property: visual };
}

function sameOrder<T>(a: T[], b: T[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export class PreviewSession {
  private readonly listeners = new Set<() => void>();
  private readonly formData = new Map<string, ReturnType<typeof fieldData>>();
  private readonly fieldRevisions = new Map<string, number>();
  private readonly groupItemRefs = new Map<string, IFormItem[]>();
  /** React Compiler requires a new view identity when a mutable builder
   * splices child membership. Action objects themselves stay detached/mutable. */
  private readonly groupViews = new Map<string, IFormGroup>();
  private readonly itemSnapshots = new Map<string, ReturnType<typeof itemData>>();
  private readonly itemRevisions = new Map<string, number>();
  private readonly layerSnapshots = new Map<number, IArtworkLayer>();
  private readonly comparedLayers = new Map<number, ReturnType<typeof renderData>>();
  private visibleGroups: IFormGroup[] = [];
  private visibleLayers: IArtworkLayer[] = [];
  private revision = 0;
  private feeRevision = 0;
  private feeData: ReturnType<typeof pricingData> = [];

  readonly groups: IFormGroup[];
  readonly layers: IArtworkLayer[];
  private readonly filters: SessionFilters;

  constructor(groups: IFormGroup[], layers: IArtworkLayer[], filters: SessionFilters) {
    this.groups = groups;
    this.layers = layers;
    this.filters = filters;
    this.publish();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVisibleGroups = () => this.visibleGroups;
  getVisibleLayers = () => this.visibleLayers;
  getRevision = () => this.revision;
  getFeeRevision = () => this.feeRevision;
  getFieldRevision = (key: string) => this.fieldRevisions.get(key) ?? 0;
  getFieldView = (key: string) => this.groupViews.get(key);
  getItemRevision = (key: string) => this.itemRevisions.get(key) ?? 0;
  getLayerSnapshot = (id: number) => this.layerSnapshots.get(id);

  /**
   * Some shared-layer operations start another asynchronous update without
   * awaiting it (for example a font change). Observe completions at the
   * builder's action boundary, not all individual property writes.
   */
  observeActions = () => {
    let active = true;
    let queued = false;
    const schedule = () => {
      if (!active || queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (active) this.publish();
      });
    };
    const cleanups: (() => void)[] = [];
    const wrappedItems = new WeakSet<IFormItem>();
    const watchItems = () => {
      for (const group of this.groups) {
        for (const item of group.children) {
          if (wrappedItems.has(item)) continue;
          wrappedItems.add(item);
          const original = item.updateLayer;
          const wrapped: typeof original = function (...args) {
            const result = original.apply(item, args);
            schedule();
            if (result) void result.then(schedule, schedule);
            return result;
          };
          item.updateLayer = wrapped;
          cleanups.push(() => {
            if (item.updateLayer === wrapped) item.updateLayer = original;
          });
        }
      }
    };
    watchItems();
    const unsubscribe = this.subscribe(watchItems);
    return () => {
      active = false;
      unsubscribe();
      for (const cleanup of cleanups) cleanup();
    };
  };

  /** Update form-only title metadata without invalidating canvas snapshots,
   * condition membership, or other form fields. */
  publishLabels(layer: IArtworkLayer, groups: IFormGroup[]) {
    let changed = false;
    for (const group of groups) {
      const data = fieldData(group);
      if (!isEqual(this.formData.get(group.key), data)) {
        this.formData.set(group.key, cloneDeep(data));
        this.groupViews.set(group.key, { ...group, children: [...group.children] });
        this.fieldRevisions.set(group.key, this.getFieldRevision(group.key) + 1);
        changed = true;
      }
      for (const item of group.children) {
        const data = itemData(group, item);
        if (!isEqual(this.itemSnapshots.get(item.key), data)) {
          this.itemSnapshots.set(item.key, cloneDeep(data));
          this.itemRevisions.set(item.key, this.getItemRevision(item.key) + 1);
          changed = true;
        }
      }
    }
    if (changed) {
      this.revision++;
      for (const listener of this.listeners) listener();
    }
  }

  /**
   * Publish at action boundaries, including before/after async form updates.
   * Reconcile actual changed values, not only the edited layer: multiple-control
   * and shared-image handlers can mutate other detached objects in the same action.
   */
  publish = () => {
    let changed = false;
    for (const group of this.groups) {
      const data = fieldData(group);
      const itemRefs = this.groupItemRefs.get(group.key);
      const itemsReplaced = !itemRefs || !sameOrder(itemRefs, group.children);
      if (itemsReplaced || !isEqual(this.formData.get(group.key), data)) {
        this.groupItemRefs.set(group.key, [...group.children]);
        this.formData.set(group.key, cloneDeep(data));
        this.groupViews.set(group.key, { ...group, children: [...group.children] });
        this.fieldRevisions.set(group.key, this.getFieldRevision(group.key) + 1);
        changed = true;
      }
      for (const item of group.children) {
        const data = itemData(group, item);
        if (!isEqual(this.itemSnapshots.get(item.key), data)) {
          this.itemSnapshots.set(item.key, cloneDeep(data));
          this.itemRevisions.set(item.key, this.getItemRevision(item.key) + 1);
          changed = true;
        }
      }
    }

    const changedLayers = new Set<number>();
    for (const layer of this.layers) {
      const data = renderData(layer);
      if (!isEqual(this.comparedLayers.get(layer.id), data)) {
        this.comparedLayers.set(layer.id, cloneDeep(data));
        this.layerSnapshots.set(layer.id, cloneDeep(layer));
        changedLayers.add(layer.layer_id);
      }
    }
    // Shared image renderers resolve another layer through the stable
    // mockup context. Refresh their own snapshot if that source changes.
    let dependent: boolean;
    do {
      dependent = false;
      for (const layer of this.layers) {
        if (
          !changedLayers.has(layer.layer_id) &&
          layer.property?.anotherLayer?.layer &&
          changedLayers.has(layer.property.anotherLayer.layer)
        ) {
          changedLayers.add(layer.layer_id);
          this.layerSnapshots.set(layer.id, cloneDeep(layer));
          dependent = true;
        }
      }
    } while (dependent);
    changed ||= changedLayers.size > 0;

    const { visibleGroups, visibleLayers } = this.filters(
      [...this.layers].sort((a, b) => a.index_layer - b.index_layer),
      this.groups,
    );
    if (!sameOrder(this.visibleGroups, visibleGroups)) {
      this.visibleGroups = visibleGroups;
      changed = true;
    }
    const nextFees = pricingData(visibleGroups);
    if (!isEqual(this.feeData, nextFees)) {
      this.feeData = cloneDeep(nextFees);
      this.feeRevision++;
      changed = true;
    }
    if (
      !sameOrder(
        this.visibleLayers.map((layer) => layer.id),
        visibleLayers.map((layer) => layer.id),
      )
    ) {
      this.visibleLayers = visibleLayers;
      changed = true;
    }
    if (changed) {
      this.revision++;
      for (const listener of this.listeners) listener();
    }
  };
}
