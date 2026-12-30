import { selectLayers, useEditorApi } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { LayerEmitValues } from "@pod/contexts/front/FormContext";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup, IFormItem } from "@pod/types/preview";
import type { EventEmitter } from "ahooks/lib/useEventEmitter";
import { cloneDeep, isEqual } from "lodash";
import { useCallback, useEffect, useRef, useState } from "react";
import { LayerFormBuilder } from "./useFormItems";
import { createPreviewSession } from "./usePreviewSession";
import {
  changedLabelPaths,
  expandPreviewDependencies,
  patchPreviewLabels,
  mergePreviewConfig,
  isConditionOnlyChange,
  changedResourceIds,
  usesChangedResource,
} from "@pod/stores/preview/editor-preview-config";

type Snapshot = {
  artwork: IArtwork;
  templateId: number | null;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  session: ReturnType<typeof createPreviewSession>;
};
type Controller = Snapshot & {
  source: IArtwork;
  sourceLayers: readonly IArtworkLayer[];
  groupsRef: { current: IFormGroup[] };
  pending: Set<number>;
  defaults: Map<string, unknown>;
  running: boolean;
  active: boolean;
  stopObserving: () => void;
};

function otherDocumentMetadataChanged(a: IArtwork, b: IArtwork) {
  return Object.keys({ ...a, ...b }).some(
    (key) =>
      key !== "templates" &&
      key !== "clipart_categories" &&
      a[key as keyof IArtwork] !== b[key as keyof IArtwork],
  );
}

function buyerValue(item: IFormItem, value: unknown): { value: unknown } | null {
  if (value === undefined) return null;
  if (
    ["imageUpload", "locationPicker", "songSelect"].includes(item.type) ||
    item.childrenOptions ||
    item.key.endsWith("_group")
  )
    return null;
  if (item.select?.options) {
    if (value == null) return { value: undefined };
    const option = item.select.options.find((option) => option.id === value);
    return option ? { value: option } : null;
  }
  if (typeof value === "string" && item.input?.limit && value.length > item.input.limit)
    return null;
  if (
    typeof value === "number" &&
    ((item.input?.min != null && value < item.input.min) ||
      (item.input?.max != null && value > item.input.max))
  )
    return null;
  return { value };
}

/** Keep one detached simulation for a design/template. Store subscriptions
 * observe edits immediately, while the incremental builder owns async resource
 * resolution and never resets an unrelated buyer input. */
export function useEditorPreviewSync(emitter: EventEmitter<LayerEmitValues>) {
  const api = useEditorApi();
  const controller = useRef<Controller | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const drain = useCallback(
    async function drain(c: Controller) {
      if (c.running || !c.active) return;
      c.running = true;
      try {
        while (c.active && c.pending.size) {
          const ids = new Set(c.pending);
          c.pending.clear();
          const layerRefs = new Map(
            c.layers.filter((layer) => ids.has(layer.id)).map((layer) => [layer.id, layer]),
          );
          let built: IFormGroup[];
          try {
            built = await new LayerFormBuilder(
              c.layers,
              window.phpData?.currency_symbol || c.artwork.templates[0]?.currency_symbol || "¥",
              c.artwork.clipart_categories || [],
              true,
              undefined,
              undefined,
              emitter,
              c.groupsRef,
            ).build(ids);
          } catch (error) {
            if (c.active) console.error("生成个性化表单失败", error);
            continue;
          }
          if (!c.active) return;
          // A slow resource request may complete after a newer editor edit.
          // Keep newer layer/group generations intact.
          const current = new Map(c.layers.map((layer) => [layer.id, layer]));
          const completed = new Set(
            [...ids].filter((id) => !c.pending.has(id) && current.get(id) === layerRefs.get(id)),
          );
          // Metadata/geometry changes must not clear the buyer's in-progress
          // answer when the configured default and control type remain the same.
          const previousItems = new Map(
            c.formGroups.flatMap((group) =>
              group.children.map((item) => [item.key, item] as const),
            ),
          );
          for (const group of built.filter((group) => completed.has(group.layer.id))) {
            for (const item of group.children) {
              const old = previousItems.get(item.key);
              const configuredDefault = cloneDeep(item.value);
              const baseline = c.defaults.get(item.key);
              if (
                old &&
                old.type === item.type &&
                c.defaults.has(item.key) &&
                isEqual(baseline, configuredDefault) &&
                !isEqual(old.value, baseline)
              ) {
                const restore = buyerValue(item, old.value);
                if (restore) {
                  item.value = cloneDeep(old.value);
                  try {
                    await item.updateLayer(restore.value, true);
                  } catch {
                    /* The active configuration may reject a saved answer. */
                  }
                }
              }
              c.defaults.set(item.key, configuredDefault);
            }
          }
          if (!c.active) return;
          for (const id of completed)
            if (
              c.pending.has(id) ||
              c.layers.find((layer) => layer.id === id) !== layerRefs.get(id)
            )
              completed.delete(id);
          const next = c.formGroups.filter(
            (group) => !completed.has(group.layer.id) && current.has(group.layer.id),
          );
          next.push(
            ...built.filter(
              (group) =>
                completed.has(group.layer.id) && current.get(group.layer.id) === group.layer,
            ),
          );
          next.sort((a, b) => a.layer.index_preview - b.layer.index_preview);
          c.formGroups.splice(0, c.formGroups.length, ...next);
          c.session.publish();
        }
      } finally {
        c.running = false;
        if (c.active) setRefreshing(false);
      }
    },
    [emitter],
  );

  const reset = useCallback(() => {
    const state = api.getState();
    const previous = controller.current;
    if (previous) {
      previous.active = false;
      previous.stopObserving();
    }
    controller.current = null;
    if (!state.artwork) {
      setSnapshot(null);
      setRefreshing(false);
      return;
    }
    const artwork = cloneDeep(state.artwork);
    const sourceLayers = selectLayers(state);
    const layers =
      artwork.templates.find((item) => item.id === state.currentTemplateId)?.layers ??
      cloneDeep(sourceLayers);
    const formGroups: IFormGroup[] = [];
    const session = createPreviewSession(layers, formGroups);
    const c: Controller = {
      artwork,
      templateId: state.currentTemplateId,
      layers,
      formGroups,
      session,
      source: state.artwork,
      sourceLayers,
      groupsRef: { current: formGroups },
      pending: new Set(layers.map((layer) => layer.id)),
      defaults: new Map(),
      active: true,
      running: false,
      stopObserving: session.observeActions(),
    };
    controller.current = c;
    setSnapshot(c);
    setRefreshing(true);
    void drain(c);
  }, [api, drain]);

  useEffect(() => {
    reset();
    const unsubscribe = api.subscribe((state) => {
      const c = controller.current;
      if (c && state.artwork === c.source && state.currentTemplateId === c.templateId) return;
      if (
        !state.artwork ||
        !c ||
        state.artwork.id !== c.artwork.id ||
        state.currentTemplateId !== c.templateId ||
        otherDocumentMetadataChanged(c.source, state.artwork)
      ) {
        if (state.artwork !== c?.source || state.currentTemplateId !== c?.templateId) reset();
        return;
      }
      if (state.artwork === c.source) return;
      const incoming = selectLayers(state);
      const oldSource = c.sourceLayers;
      const oldById = new Map(oldSource.map((layer) => [layer.id, layer]));
      const byId = new Map(c.layers.map((layer) => [layer.id, layer]));
      const dirty = new Set<number>();
      const resourceChanges = changedResourceIds(
        c.source.clipart_categories,
        state.artwork.clipart_categories,
      );
      const resourceChanged = resourceChanges.size > 0;
      const nextIds = new Set(incoming.map((layer) => layer.id));
      for (const old of oldSource) if (!nextIds.has(old.id)) dirty.add(old.id);
      for (const fresh of incoming) {
        const before = oldById.get(fresh.id);
        const layerResourcesChanged = usesChangedResource(fresh, resourceChanges);
        if (!layerResourcesChanged && before === fresh) continue;
        const detached = byId.get(fresh.id);
        if (
          !layerResourcesChanged &&
          before &&
          detached &&
          !c.running &&
          !c.pending.has(fresh.id)
        ) {
          if (isConditionOnlyChange(before, fresh)) {
            detached.property.condition = cloneDeep(fresh.property.condition);
            for (const group of c.formGroups.filter((g) => g.layer === detached)) {
              group.condition_layer_id = detached.property.condition?.layer?.value;
              group.condition_target_ids = detached.property.condition?.layer?.valueTargetIds;
            }
            c.session.publish();
            continue;
          }
          const paths = changedLabelPaths(before, fresh);
          const related = expandPreviewDependencies(new Set([fresh.id]), incoming);
          if (paths?.length && related.size === 1) {
            const affected = patchPreviewLabels(detached, fresh, c.formGroups, paths);
            c.session.publishLabels(detached, affected);
            continue;
          }
        }
        dirty.add(fresh.id);
      }
      c.source = state.artwork;
      c.sourceLayers = incoming;
      if (resourceChanged)
        c.artwork.clipart_categories = cloneDeep(state.artwork.clipart_categories);
      if (!dirty.size) return;
      expandPreviewDependencies(dirty, oldSource);
      expandPreviewDependencies(dirty, incoming);
      // Stable array identity is shared by every existing form action.
      const next = incoming.map((layer) => {
        const detached = byId.get(layer.id),
          before = oldById.get(layer.id);
        if (!detached || !before) return cloneDeep(layer);
        if (!dirty.has(layer.id)) return detached;
        return mergePreviewConfig(before, layer, detached);
      });
      c.layers.splice(0, c.layers.length, ...next);
      for (const id of dirty) c.pending.add(id);
      // Removed fields disappear immediately. Changed form groups stay usable
      // until their replacement finishes, avoiding an empty/flickering panel.
      const surviving = c.formGroups.filter((group) => nextIds.has(group.layer.id));
      if (surviving.length !== c.formGroups.length)
        c.formGroups.splice(0, c.formGroups.length, ...surviving);
      c.session.publish();
      void drain(c);
    });
    return () => {
      unsubscribe();
      const c = controller.current;
      if (c) {
        c.active = false;
        c.stopObserving();
      }
      controller.current = null;
    };
  }, [api, reset, drain]);
  return { snapshot, refreshing, refresh: reset };
}
