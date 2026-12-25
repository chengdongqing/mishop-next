import { useEffect } from "react";
import { useRequest } from "ahooks";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import { ResourceType } from "@pod/enums/resource";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { IResource, IResourceCategory } from "@pod/types/resource";
import { fetchRelationResource, fetchRelationTreeResources } from "@pod/services/common";

function choiceSource(layer: IArtworkLayer | null | undefined) {
  const p = layer?.property;
  switch (layer?.type) {
    case LayerType.IMAGE:
      if (p?.individuation_image?.option === ImageLayerOption.CLIPART_GROUP)
        return {
          kind: "tree" as const,
          id: p.clipartGroup?.group?.valueCategoryId,
        };
      if (p?.individuation_image?.option === ImageLayerOption.CLIPART)
        return {
          kind: ResourceType.IMAGE,
          id: p.clipart?.category?.valueCategoryId,
        };
      break;
    case LayerType.OPTION:
      return {
        kind: ResourceType.ADDITION,
        id: p?.base_option?.category?.value,
      };
    case LayerType.PRODUCT:
      return {
        kind: ResourceType.PRODUCT,
        id: p?.base_product?.category?.value,
      };
    case LayerType.COLOR:
      return {
        kind: ResourceType.COLOR,
        id: p?.base_color?.colorSelectCategory?.value,
      };
  }
  return undefined;
}
/** Tag every result with its source. Rapid target changes can never display
 * or prune selections using the preceding target's late response. */
export function useConditionChoices(layer: IArtworkLayer | null | undefined) {
  const source = choiceSource(layer);
  const id = source?.id || undefined,
    kind = source?.kind;
  const key = id && kind ? kind + ":" + id : "";
  const { data, loading, run, cancel } = useRequest(
    async (kind: ResourceType | "tree", id: number, key: string) => {
      const items =
        kind === "tree"
          ? (await fetchRelationTreeResources(id)).data?.filter(
              (category) => Number(category.pid) === id,
            ) || []
          : (await fetchRelationResource(kind, id)).data?.rows || [];
      return { key, items };
    },
    { manual: true },
  );
  useEffect(() => {
    cancel();
    if (id && kind) run(kind, id, key);
    return cancel;
  }, [key, run, cancel]);
  const current = data?.key === key ? data.items : undefined;
  return {
    resources: kind !== "tree" ? (current as IResource[] | undefined) : undefined,
    categories: kind === "tree" ? (current as IResourceCategory[] | undefined) : undefined,
    loading: !!key && loading,
    choices: current,
  };
}
