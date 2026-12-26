import { LayerEmitValues } from "@pod/contexts/front/FormContext";
import { useFrontContext1 } from "@pod/contexts/front/FrontContext";
import { LayerType } from "@pod/enums/layer";
import {
  AdditionalOptionLayerForm,
  AdditionalProductLayerForm,
  CalendarLayerForm,
  ColorLayerForm,
  ImageLayerForm,
  MusicLayerForm,
  NeonLayerForm,
  ParagraphLayerForm,
  TextLayerForm,
} from "@pod/layers";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import { IResourceCategory } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { useReactive, useMemoizedFn } from "ahooks";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import { RefObject, useEffect, useState, useRef } from "react";

const emptyGroups: IFormGroup[] = [];

export default function useFormItems(
  artwork: IArtwork | null,
  layers: IArtworkLayer[],
  manual: boolean = false,
  direction: string | undefined = undefined,
  emitter: EventEmitter<LayerEmitValues>,
  scoped = false,
) {
  // 最终的表单数据
  const formGroups = useReactive<{ value: IFormGroup[] }>({
    value: [],
  });
  // Scoped consumers publish through a detached PreviewSession. Keep the
  // legacy reactive behavior for other preview surfaces during migration.
  const [scopedSnapshot, setScopedSnapshot] = useState<{
    layers: IArtworkLayer[];
    groups: IFormGroup[];
  } | null>(null);
  const setGroups = (groups: IFormGroup[]) => {
    if (scoped) setScopedSnapshot({ layers, groups });
    else formGroups.value = groups;
  };
  // 是否刷新中
  const [refreshing, setRefreshing] = useState(false);
  // 资源池
  const resourcePool = artwork?.clipart_categories || [];

  const frontCtx = useFrontContext1();

  /**
   * 生成表单数据
   */
  const generation = useRef(0);
  const loadingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refresh = useMemoizedFn(async (showLoading = true) => {
    const current = ++generation.current;
    if (loadingTimer.current) clearTimeout(loadingTimer.current);
    if (showLoading) setRefreshing(true);
    let groupCount = 0;
    try {
      const builder = new LayerFormBuilder(
        layers,
        window.phpData?.currency_symbol || artwork?.templates[0]?.currency_symbol || "¥",
        resourcePool,
        true,
        frontCtx?.langData,
        direction,
        emitter,
      );
      const groups = await builder.build();
      groupCount = groups.length;
      if (current === generation.current) setGroups(groups);
    } catch (error) {
      if (current === generation.current) {
        setGroups([]);
        console.error("生成个性化表单失败", error);
      }
    } finally {
      if (current === generation.current && showLoading)
        loadingTimer.current = setTimeout(
          () => {
            if (current === generation.current) setRefreshing(false);
          },
          groupCount ? 300 : 0,
        );
    }
  });
  useEffect(() => {
    if (!manual) void refresh();
    return () => {
      generation.current++;
      if (loadingTimer.current) clearTimeout(loadingTimer.current);
    };
  }, [layers, manual, refresh]);

  return [
    {
      formGroups: scoped
        ? scopedSnapshot?.layers === layers
          ? scopedSnapshot.groups
          : emptyGroups
        : formGroups.value,
      refreshing,
      ready: scoped ? scopedSnapshot?.layers === layers : !refreshing,
    },
    refresh,
  ] as const;
}

export class LayerFormBuilder {
  private readonly layers: IArtworkLayer[];
  private readonly groups: RefObject<IFormGroup[]>;

  constructor(
    layers: IArtworkLayer[],
    private currencySymbol: string,
    private resourcePool: IResourceCategory[],
    private shouldApplyDefaultValue: boolean,
    private langData: ILanguagePack | undefined,
    private direction: string | undefined,
    private emitter: EventEmitter<LayerEmitValues> | undefined,
    liveGroups?: RefObject<IFormGroup[]>,
  ) {
    this.groups = liveGroups ?? { current: [] };
    // Editor preview keeps this array stable so existing callbacks always
    // resolve current layers after additions, removals and configuration edits.
    this.layers = liveGroups
      ? layers
      : Array.from(layers).sort((a, b) => a.index_preview - b.index_preview);
  }

  async build(ids?: ReadonlySet<number>) {
    const groups = await Promise.all(
      [...this.layers]
        .sort((a, b) => a.index_preview - b.index_preview)
        .filter((item) => item.visible && (!ids || ids.has(item.id)))
        .map(async (layer) => {
          // 每个图层可能有多个表单项
          let items: IFormGroup[] = [];

          // 根据图层类型创建表单项
          switch (layer.type) {
            case LayerType.IMAGE:
              items = await new ImageLayerForm(
                layer,
                this.resourcePool,
                this.layers,
                this.groups,
                this.shouldApplyDefaultValue,
                this.langData,
                this.emitter,
              ).create();
              break;
            case LayerType.TEXT:
              items = await new TextLayerForm(
                layer,
                this.resourcePool,
                this.layers,
                this.groups,
                this.langData,
                this.currencySymbol,
                this.direction!,
              ).create();
              break;
            case LayerType.PARAGRAPH:
              items = await new ParagraphLayerForm(
                layer,
                this.resourcePool,
                this.layers,
                this.groups,
                this.langData,
              ).create();
              break;
            case LayerType.OPTION:
              items = await new AdditionalOptionLayerForm(
                layer,
                this.resourcePool,
                this.layers,
                this.groups,
                this.currencySymbol,
                this.direction!,
              ).create();
              break;
            case LayerType.PRODUCT:
              items = await new AdditionalProductLayerForm(
                layer,
                this.resourcePool,
                this.direction!,
              ).create();
              break;
            case LayerType.COLOR:
              items = await new ColorLayerForm(layer, this.resourcePool, this.langData).create();
              break;
            case LayerType.MUSIC:
              items = await new MusicLayerForm(layer, this.layers).create();
              break;
            case LayerType.CALENDAR:
              items = await new CalendarLayerForm(
                layer,
                this.resourcePool,
                this.layers,
                this.groups,
                this.langData,
              ).create();
              break;
            case LayerType.NEON:
              items = await new NeonLayerForm(
                layer,
                this.resourcePool,
                this.currencySymbol,
                this.direction!,
              ).create();
          }
          return items;
        }),
    );

    const built = groups.flat();
    if (!ids) this.groups.current = built;
    return this.handleMultipleControlFilter(built);
  }

  private handleMultipleControlFilter(groups: IFormGroup[]) {
    return groups.filter((item) => {
      return !item.layer.multiple_control?.some((c) => {
        if (["text", "paragraph"].includes(item.layer.type)) {
          if (c.type === "text" && item.children.some((c1) => c1.key.endsWith("input"))) {
            return c.visible === false;
          }
          if (c.type === "font" && item.children.some((c1) => c1.key.endsWith("font"))) {
            return c.visible === false;
          }
          if (c.type === "color" && item.children.some((c1) => c1.key.endsWith("color"))) {
            return c.visible === false;
          }
          return false;
        }
        return c.visible === false;
      });
    });
  }
}
