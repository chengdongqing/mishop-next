import { LayerEmitValues } from "@pod/contexts/front/FormContext";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import { ResourceCategory } from "@pod/enums/resource";
import { MusicForm } from "@pod/layers/music/MusicLayerForm";
import { IArtworkLayer, IArtworkLayerProperty, ImageTextOption } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory, TooltipType } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { sleep } from "@pod/utils/common";
import {
  createMapboxSnapshot,
  formatLatLngDD,
  formatLatLngDMM,
  formatLatLngDMS,
  toLngLat,
  toStyleCode,
} from "@pod/utils/mapbox";
import { getShowType, handleMultipleControl, loadResourceCategory } from "@pod/utils/resource";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import { cloneDeep } from "lodash";
import { RefObject } from "react";

import { findResourceOption, resolveGroupDefault, resourceId } from "@pod/utils/resource-selection";

export class ImageLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];
  private readonly formGroups: IFormGroup[] = [];
  private readonly sharedLayerIds: number[] = [];
  private option: ImageLayerOption = ImageLayerOption.NO;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private shouldApplyDefaultValue: boolean = true,
    private langData: ILanguagePack | undefined,
    private emitter: EventEmitter<LayerEmitValues> | undefined,
  ) {
    this.keyPrefix = layer.id + "_";
    this.property = layer.property;
    this.option = layer.property.individuation_image?.option ?? ImageLayerOption.NO;

    // 是否共享图层
    if (
      layer.property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
      layer.property.anotherLayer?.layer
    ) {
      this.withSharedLayer = true;
      this.handleLayerSharing(layers);
    }
    const property = this.property;

    // 收集共享此图层的图层id
    this.sharedLayerIds = this.collectSharedLayerIds();

    // 表单标题
    const labelOptions: Record<number, string | undefined> = {
      [ImageLayerOption.CLIPART]: property.clipart?.title,
      [ImageLayerOption.CLIPART_GROUP]: property.clipartGroup?.title,
      [ImageLayerOption.UPLOAD_PHOTO]: property.imageUpload?.title,
      [ImageLayerOption.MAP]: property.map?.title,
      [ImageLayerOption.IMAGE_TEXT]: property.imageText?.title,
    };
    this.label = labelOptions[this.option] || layer.title;

    // 是否必填
    switch (this.option) {
      case ImageLayerOption.CLIPART:
        this.isRequired = !!property.clipart?.requiredOn;
        break;
      case ImageLayerOption.CLIPART_GROUP:
        this.isRequired = !!property.clipartGroup?.requiredOn;
        break;
      case ImageLayerOption.UPLOAD_PHOTO:
        this.isRequired = !!property.imageUpload?.requiredOn;
        break;
      case ImageLayerOption.MAP:
        this.isRequired = !!property.map?.required;
        break;
      case ImageLayerOption.IMAGE_TEXT:
        this.isRequired = !!property.imageText?.required;
        break;
    }

    this.initializeGroup();
  }

  private initializeGroup() {
    const group = {
      key: this.keyPrefix,
      layer: this.layer,
      withSharedLayer: this.withSharedLayer,
      layerId: this.layer.id,
      layer_id: this.layer.layer_id,
      condition_layer_id: this.property.condition?.layer?.value,
      condition_target_ids: this.property.condition?.layer?.valueTargetIds,
      label: this.label,
      children: this.formItems,
      required: this.isRequired,
    };
    this.formGroups.push(group);
  }

  /**
   * 处理图层共享
   */
  private handleLayerSharing(layers: IArtworkLayer[]) {
    const property = this.property;
    const targetLayer = layers.find((item) => {
      return item.layer_id === property.anotherLayer?.layer;
    });
    if (targetLayer) {
      (
        [
          "clipart",
          "clipartGroup",
          "imageUpload",
          "map",
          "imageText",
          "condition",
        ] as (keyof IArtworkLayerProperty)[]
      ).forEach((key) => {
        if (targetLayer.property[key]) {
          Object.assign(property, { [key]: cloneDeep(targetLayer.property[key]) });
        }
      });
      this.option = targetLayer.property.individuation_image?.option ?? ImageLayerOption.NO;
    }
  }

  /**
   * 收集共享此图层的图层id
   */
  protected collectSharedLayerIds() {
    return this.layers
      .filter((item) => {
        return (
          item.type === "image" &&
          item.id !== this.layer.id &&
          item.property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
          item.property.anotherLayer?.layer === this.layer.layer_id
        );
      })
      .map((item) => item.id);
  }

  private addSwitch() {
    const ii = this.property.individuation_image;
    if (!ii?.layerToggle) {
      return;
    }

    const defaultChecked = ii?.layerDefaultEnable;
    this.formItems.push({
      key: this.keyPrefix + "_switch",
      type: "switch",
      value: !!defaultChecked,
      switch: {
        label: `${this.langData?.translate.show || "Show"} (${this.label})`,
      },
      updateLayer() {},
    });
  }

  private async addFormItems() {
    this.addSwitch();

    switch (this.option) {
      case ImageLayerOption.CLIPART:
        await this.addClipartFormItem();
        break;
      case ImageLayerOption.CLIPART_GROUP:
        await this.addClipartGroupFormItems();
        break;
      case ImageLayerOption.UPLOAD_PHOTO:
        this.addImageUploadFormItem();
        break;
      case ImageLayerOption.MAP:
        await this.addMapFormItems();
        break;
      case ImageLayerOption.IMAGE_TEXT:
        await this.addImageTextFormItem();
        break;
    }
  }

  private async addClipartFormItem() {
    const form = new ClipartForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
      this.sharedLayerIds,
      this.shouldApplyDefaultValue,
    );
    const formItem = await form.create(this.keyPrefix);
    if (formItem) this.formItems.push(formItem);
  }

  private async addClipartGroupFormItems() {
    const form = new ClipartGroupForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
      this.sharedLayerIds,
      this.shouldApplyDefaultValue,
    );
    await form.create(this.keyPrefix, this.formItems);
  }

  private addImageUploadFormItem() {
    const form = new ImageUploadForm(this.layer, this.layers, this.groups);
    const formItem = form.create(this.keyPrefix);
    this.formItems.push(formItem);
  }

  private async addMapFormItems() {
    const form = new MapForm(this.layer, this.layers, this.groups, this.emitter);
    const formItem = form.create(this.keyPrefix);
    this.formItems.push(formItem);

    if (this.property.map?.allowChangeStyle) {
      const form = new MapStylesForm(this.layer, this.resourceCategories);
      const group = await form.create(this.keyPrefix, this.withSharedLayer);
      this.formGroups.push(group);
    }
  }

  private async addImageTextFormItem() {
    const form = new ImageTextForm(this.layer, this.resourceCategories);
    const formItem = await form.create(this.keyPrefix);
    this.formItems.push(formItem);
  }

  async create() {
    await this.addFormItems();

    if (this.formItems.length) {
      return this.formGroups;
    }
    return [];
  }
}

abstract class AbstractClipartForm {
  protected showTooltip: boolean = true;
  protected tooltipType: TooltipType = "1";
  protected showThumbnails: string = "1";
  protected showType: IFormItemType = "imageSelect";
  protected dropdownMode: boolean = false;
  protected placeholder?: string;

  protected readonly property: Partial<IArtworkLayerProperty>;

  constructor(
    protected layer: IArtworkLayer,
    protected resourceCategories: IResourceCategory[],
    protected layers: IArtworkLayer[],
    protected groups: RefObject<IFormGroup[]>,
    protected sharedLayerIds: number[],
  ) {
    this.property = layer.property;
  }

  /**
   * 创建数据源
   */
  protected abstract createOptions(shouldApplyDefaultValue: boolean): void;

  /**
   * 应用默认值
   */
  protected abstract applyDefaultValue(): void;

  /**
   * 更新共享的图层
   */
  protected updateSharedLayer(res: IResource) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("clipart");
        });
        targetFormItem?.updateLayer(res, true);
      });
  }
}

/**
 * 剪贴画表单
 */
class ClipartForm extends AbstractClipartForm {
  private options: IResource[] = [];

  constructor(
    layer: IArtworkLayer,
    resourceCategories: IResourceCategory[],
    layers: IArtworkLayer[],
    groups: RefObject<IFormGroup[]>,
    sharedLayerIds: number[],
    private shouldApplyDefaultValue: boolean,
  ) {
    super(layer, resourceCategories, layers, groups, sharedLayerIds);
  }

  async createOptions() {
    const categoryId = this.property.clipart?.category?.valueCategoryId;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.CLIPART_CATEGORY,
    );
    this.options = category.list;

    if (category.type) {
      const type = Number(category.type);
      this.showType = getShowType(type, true);
      this.dropdownMode = type === 2;
    }
    if (category.json) {
      this.showTooltip =
        category.json.switch === "true" ||
        category.json.switch === "1" ||
        category.json.switch === "2";
      this.tooltipType = category.json.switch
        ? category.json.switch === "true"
          ? "1"
          : (category.json.switch.toString() as "2")
        : "0";
      this.placeholder = category.json.placeholder;
      this.showThumbnails = category.json.showThumbnails;
    }

    if (this.shouldApplyDefaultValue) {
      this.applyDefaultValue();
    }
  }

  applyDefaultValue() {
    const defaultValue = this.property.clipart?.category?.valueDefault;
    if (defaultValue) {
      const res = this.options?.find((item) => item.id === defaultValue);
      if (res) {
        const layer = this.layer;

        if (layer.tools.clipart_reposition) {
          layer.tools.__reposition = layer.tools.clipart_reposition;
        }
        layer.url = res.image_url;
        layer.__image_updated = true;

        // 初始应用多重控制
        setTimeout(() => {
          handleMultipleControl({
            layer,
            options: this.options,
            res,
            layers: this.layers,
            groups: this.groups.current,
          });
        }, 500);
      }
    }
  }

  async create(keyPrefix: string) {
    const layer = this.layer;
    // 保存原始地址
    layer.__url = layer.url;

    await this.createOptions();
    const options = this.options;

    return {
      key: keyPrefix + "_clipart",
      type: this.showType,
      value: this.property.clipart?.category?.valueDefault,
      placeholder: this.placeholder,
      select: {
        options,
        showTooltip: this.showTooltip,
        tooltipType: this.tooltipType,
        showThumbnails: this.showThumbnails,
        dropdownMode: this.dropdownMode,
      },
      updateByIndex(index: number) {
        const res = options[index];

        this.updateLayer(res, true);
        this.value = res.id;
      },
      updateLayer: (res: IResource, stopMultipleControl = false) => {
        if (layer.type === "image") {
          if (res) {
            // 获取重新定位信息
            layer.tools.__reposition = layer.tools.clipart_reposition;
            // 更新图片地址
            layer.url = res.image_url;
            layer.__image_updated = true;
          } else {
            layer.url = layer.__url;
            layer.__image_updated = false;
            delete layer.tools.__reposition;
          }
        }

        if (!stopMultipleControl) {
          handleMultipleControl({
            layer,
            options,
            res,
            layers: this.layers,
            groups: this.groups.current,
          });
        }

        this.updateSharedLayer(res);
      },
    };
  }
}

class ClipartGroupForm extends AbstractClipartForm {
  private options: IResourceCategory[] = [];

  constructor(
    layer: IArtworkLayer,
    resourceCategories: IResourceCategory[],
    layers: IArtworkLayer[],
    groups: RefObject<IFormGroup[]>,
    sharedLayerIds: number[],
    private shouldApplyDefaultValue: boolean,
  ) {
    super(layer, resourceCategories, layers, groups, sharedLayerIds);
  }

  async createOptions() {
    const clipartGroup = this.property.clipartGroup;
    const categoryId = resourceId(clipartGroup?.group?.valueCategoryId);
    if (categoryId === undefined) {
      return;
    }

    const load = () => {
      return this.resourceCategories.filter((item) => {
        return (
          resourceId(item.pid) === categoryId &&
          item.category_type === ResourceCategory.CLIPART_CATEGORY
        );
      });
    };

    const checkLoad = async (timeout = 2500) => {
      let result: IResourceCategory[] = [];
      const startTime = Date.now();

      while (!result.length && Date.now() - startTime < timeout) {
        result = load();
        if (!result.length) {
          await sleep(200);
        }
      }

      return result;
    };

    this.options = await checkLoad();
    this.showTooltip = !!clipartGroup?.tooltip;
    this.placeholder = clipartGroup?.placeholder;

    const category = this.resourceCategories.find((item) => {
      return resourceId(item.id) === categoryId;
    });
    if (category) {
      const type = Number(category.children_type || "1");
      this.showType = getShowType(type, true);
      this.dropdownMode = type === 2;
      this.showThumbnails = category.json?.showThumbnails ?? this.showThumbnails;
    }

    if (this.shouldApplyDefaultValue) {
      this.applyDefaultValue();
    }
  }

  applyDefaultValue() {
    const clipartGroup = this.property.clipartGroup;
    const group = resolveGroupDefault(
      this.options,
      clipartGroup?.group?.valueDefaultGroup,
      clipartGroup?.group?.valueDefault,
    );
    const res = findResourceOption(group?.list, clipartGroup?.group?.valueDefault);

    if (res) {
      const layer = this.layer;

      const reposition = layer.tools.grouped_reposition?.[res.relation_id];
      if (reposition) {
        layer.tools.__reposition = reposition;
      }
      layer.url = res.image_url;
      layer.__image_updated = true;
    }
  }

  async create(keyPrefix: string, formItems: IFormItem[]) {
    this.layer.__url = this.layer.url;

    await this.createOptions();

    const clipartGroup = this.property.clipartGroup;
    const defaultGroup = resolveGroupDefault(
      this.options,
      clipartGroup?.group?.valueDefaultGroup,
      clipartGroup?.group?.valueDefault,
    );
    const defaultValue = defaultGroup?.id;
    // 保存子级的选中值，以便在切换剪贴画组后恢复
    const childrenValues: Record<number, number | undefined> = {};
    // 当前选中的子级的id
    let activeChildId: number | undefined;

    // 剪贴画父类
    const groupFormItem: IFormItem = {
      key: keyPrefix + "_clipart_group",
      type: this.showType,
      value: defaultValue,
      // Applied category is committed only by an actually valid child.
      appliedValue: undefined,
      placeholder: this.placeholder,
      select: {
        options: this.options,
        showTooltip: this.showTooltip,
        tooltipType: this.tooltipType,
        showThumbnails: this.showThumbnails,
        dropdownMode: this.dropdownMode,
      },
      updateLayer: (res: IResourceCategory) => {
        // 先删除子级
        removeChild(this.property);

        if (res) {
          if (res.list && !res.list?.length) {
            // No child means no applied selection or stale condition/price.
            this.layer.url = undefined;
            this.layer.__image_updated = false;
            delete this.layer.tools.__reposition;
            delete groupFormItem.appliedValue;
            delete groupFormItem.childrenOptions;
            delete groupFormItem.childrenValue;
            activeChildId = undefined;
          } else {
            // 默认值
            const defaultValue =
              childrenValues[res.id] || (activeChildId && childrenValues[activeChildId]);
            // 添加子级
            addChild(res, defaultValue);
          }
        } else {
          this.layer.url = this.layer.__url;
          this.layer.__image_updated = false;
          delete this.layer.tools.__reposition;
          delete groupFormItem.appliedValue;
          delete groupFormItem.childrenOptions;
          delete groupFormItem.childrenValue;
          activeChildId = undefined;
        }

        // 处理剪贴画组图层共享，共享的图层也要加上子级
        this.updateSharedGroupLayer(res);
      },
    };
    formItems.push(groupFormItem);

    /**
     * 添加子级
     */
    const addChild = (res: IResourceCategory, defaultValue?: number) => {
      const options =
        this.options?.find((item) => {
          return item.id === res.id;
        })?.list || [];
      // 此选项中不包含选中的子项则不赋默认值，避免混淆
      if (defaultValue && !findResourceOption(options, defaultValue)) {
        // 缓存当前选中的那个子级及其可选项
        groupFormItem.childrenOptions =
          this.options?.find((item) => {
            return item.id === activeChildId;
          })?.list || [];
        groupFormItem.childrenValue = defaultValue;

        defaultValue = undefined;
      }

      const layer = this.layer;
      const type = Number(res.type);

      const childFormItem: IFormItem = {
        key: keyPrefix + "_clipart",
        type: getShowType(type, true),
        value: defaultValue,
        label:
          // 子级显示为缩略图时，显示单独form label
          this.showType === "imageSelect" && !this.dropdownMode ? res.name : undefined,
        placeholder: res.json?.placeholder,
        select: {
          options,
          dropdownMode: type === 2,
          showTooltip:
            res.json?.switch === "true" || res.json?.switch === "1" || res.json?.switch === "2",
          tooltipType: res.json.switch
            ? res.json.switch === "true"
              ? "1"
              : (res.json.switch.toString() as "2")
            : "0",
          showThumbnails: res.json?.showThumbnails,
        },
        updateLayer: (currentRes: IResource) => {
          if (layer.type !== "image") {
            return;
          }

          if (currentRes) {
            layer.tools.__reposition = layer.tools.grouped_reposition?.[currentRes.relation_id];
            layer.url = currentRes.image_url;
            layer.__image_updated = true;

            activeChildId = res.id;
            // 更新组的实际值
            groupFormItem.appliedValue = res.id;
            delete groupFormItem.childrenOptions;
            delete groupFormItem.childrenValue;
          } else {
            layer.url = layer.__url;
            layer.__image_updated = false;
            delete layer.tools.__reposition;
            delete groupFormItem.appliedValue;
            delete groupFormItem.childrenOptions;
            delete groupFormItem.childrenValue;
            activeChildId = undefined;
          }

          this.updateSharedLayer(currentRes);
          childrenValues[res.id] = currentRes?.id;
        },
      };

      // 剪贴画子类
      formItems.push(childFormItem);

      // 切换父级后直接应用默认子级的值
      if (defaultValue) {
        const res = findResourceOption(options, defaultValue);
        if (res) childFormItem.updateLayer(res);
      }
    };

    const removeChild = (property: Partial<IArtworkLayerProperty>) => {
      const ii = property.individuation_image;
      if (!ii?.layerToggle && formItems.length === 2) {
        formItems.splice(1, 1);
      } else if (ii?.layerToggle && formItems.length === 3) {
        formItems.splice(2, 1);
      }
    };

    const cachedGroup = findResourceOption(
      this.options,
      this.layer.__cached_form_items?.[keyPrefix + "_clipart_group"],
    );
    const res = cachedGroup ?? defaultGroup;
    // 恢复有效缓存或合法默认子类；根类别不是可以选择的子类。
    if (res && this.shouldApplyDefaultValue) {
      // 切换模板时恢复缓存的选中的剪贴画
      const clipartValue = resourceId(this.layer.__cached_form_items?.[keyPrefix + "_clipart"]);
      if (clipartValue) {
        for (const option of this.options) {
          if (findResourceOption(option.list, clipartValue)) {
            childrenValues[option.id] = clipartValue;
            break;
          }
        }
      }

      groupFormItem.value = res.id;
      if (res.list?.length)
        addChild(
          res,
          childrenValues[res.id] ??
            findResourceOption(res.list, clipartGroup?.group?.valueDefault)?.id,
        );
    }
  }

  /**
   * 更新共享的图层
   */
  private updateSharedGroupLayer(res: IResourceCategory) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => {
        return this.sharedLayerIds.includes(item.layerId) && item.children.length === 1;
      })
      .forEach((item) => {
        const targetFormItem = item.children[0];
        targetFormItem?.updateLayer(res);
      });
  }
}

class ImageUploadForm {
  // 共享此图层的图层id数组
  private sharedLayerIds: number[] = [];

  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
  ) {
    this.collectSharedLayerIds();
  }

  create(keyPrefix: string): IFormItem {
    const layer = this.layer;
    const imageUpload = layer.property.imageUpload;

    return {
      key: keyPrefix + "_image_upload",
      type: "imageUpload",
      upload: {
        cropEnabled: imageUpload?.type === 2,
        repositionEnabled: imageUpload?.type === 3,
      },
      updateLayer: (url: string) => {
        // 保存上传的图片
        layer.__uploaded_url = url;
        layer.url = url;
        layer.__image_updated = true;

        this.updateSharedLayer(url);
      },
    };
  }

  /**
   * 收集共享此图层的图层id
   */
  private collectSharedLayerIds() {
    this.sharedLayerIds = this.layers
      .filter((item) => {
        return (
          item.type === "image" &&
          item.id !== this.layer.id &&
          item.property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
          item.property.anotherLayer?.layer === this.layer.layer_id
        );
      })
      .map((item) => item.id);
  }

  /**
   * 更新共享的图层
   */
  private updateSharedLayer(url: string) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("image_upload");
        });
        targetFormItem?.updateLayer(url);
      });
  }
}

class MapForm {
  // 以来此图层的图层数组
  private dependentLayers: IArtworkLayer[] = [];

  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private emitter: EventEmitter<LayerEmitValues> | undefined,
  ) {
    this.collectDependentLayers();
  }

  create(keyPrefix: string): IFormItem {
    return {
      key: keyPrefix + "_map",
      type: "locationPicker",
      updateLayer: () => {
        this.updateDependentLayers();
      },
    };
  }

  private collectDependentLayers() {
    this.dependentLayers = this.layers.filter(
      (layer) =>
        layer.type === LayerType.TEXT &&
        layer.property.base_text?.populateEnabled &&
        layer.property.base_text.populateLayerId === this.layer.layer_id,
    );
  }

  /**
   * 更新依赖的图层
   */
  private updateDependentLayers() {
    if (!this.dependentLayers.length) {
      return;
    }

    const { map } = this.layer.property;
    const place = map?.__place;

    // 预处理好插值表达式与其对应的值
    const mapping: Record<string, string | null | undefined> = {
      name: place?.title,
      place_name: place?.place,
      lat: place?.center?.lat.toFixed(7),
      lng: place?.center?.lng.toFixed(7),
      "lat:dd": formatLatLngDD(place?.center?.lat, true),
      "lng:dd": formatLatLngDD(place?.center?.lng, false),
      "lat:dms": formatLatLngDMS(place?.center?.lat, true),
      "lng:dms": formatLatLngDMS(place?.center?.lng, false),
      "lat:dmm": formatLatLngDMM(place?.center?.lat, true),
      "lng:dmm": formatLatLngDMM(place?.center?.lng, false),
    };

    this.dependentLayers.forEach((layer) => {
      const bt = layer.property.base_text;
      // 替换插值
      let replacedValue = bt?.populateValues?.replace(/\{\{([\w:]+)}}/g, (_, key) => {
        return mapping[key] ?? "";
      });
      if (replacedValue) {
        const limit = layer.property.individuation_text?.inputLimit;
        if (limit) {
          replacedValue = replacedValue.slice(0, limit);
        }

        // 更新文本图层本身的值
        layer.tools.text = replacedValue;
        // 更新图层对应的表单的值
        const formItem = this.groups.current
          .find((g) => {
            return g.layerId === layer.id;
          })
          ?.children.find((c) => c.key.endsWith("_input"));
        if (formItem) {
          formItem.value = replacedValue;
          this.emitter?.emit({
            layerId: layer.id,
            formKey: formItem.key,
            value: replacedValue,
          });
        }
      }

      // 处理文本缩放
      MusicForm.updateTextScale(layer);
    });
  }
}

class MapStylesForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
  ) {}

  private async createOptions() {
    const categoryId = this.layer.property.map?.styleCategoryId;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.MAP_STYLES,
    );
    if (category?.list) {
      this.options = category.list;

      const type = Number(category.type);
      this.showType = getShowType(type, true);
      this.dropdownMode = type === 2;
      if (category.json) {
        this.showTooltip = category.json.switch === "true" || category.json.switch === "1";
        this.placeholder = category.json.placeholder;
        this.showThumbnails = category.json.showThumbnails;
      }
    }
  }

  async create(keyPrefix: string, withSharedLayer: boolean): Promise<IFormGroup> {
    await this.createOptions();

    const options = this.options;
    const key = keyPrefix + "_map_styles";
    const layer = this.layer;
    const { property } = layer;
    const map = property.map!;

    // 保存原始值
    map.__styleURL = map.styleURL;

    // 应用默认值
    const defaultValue = map.styleCategoryDefaultValue;
    if (defaultValue) {
      const option = options.find((item) => item.id === defaultValue);
      if (option) {
        map.styleURL = option.map_style_url;
        map.__styleName = option.name;
        this.applyMapStyle();
      }
    }

    return {
      key,
      layer,
      withSharedLayer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: property.condition?.layer?.value,
      condition_target_ids: property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: keyPrefix,
      label: map.styleTitle || "Select map style",
      children: [
        {
          key: key + "_map_styles",
          type: this.showType,
          placeholder: this.placeholder,
          value: defaultValue,
          select: {
            options,
            showTooltip: this.showTooltip,
            showThumbnails: this.showThumbnails,
            dropdownMode: this.dropdownMode,
          },
          updateLayer: async (res: IResource) => {
            if (!res) {
              map.styleURL = map.__styleURL;
            } else {
              map.styleURL = res.map_style_url;
            }
            map.__styleName = res?.name;

            this.applyMapStyle();
          },
        },
      ],
    };
  }

  private applyMapStyle() {
    const map = this.layer.property.map!;
    if (!map?.latLng || map.zoom === undefined || !map.styleURL) {
      return;
    }

    const lngLat = map.__place?.center ?? toLngLat(map.latLng);
    const styleCode = toStyleCode(map.styleURL)!;

    map.snapshot = createMapboxSnapshot({
      styleCode,
      longitude: lngLat.lng,
      latitude: lngLat.lat,
      zoom: map.__place?.zoom ?? map.zoom,
      aspectRatio: map.aspectRatio!,
    });
  }
}

class ImageTextForm {
  private readonly it: Partial<ImageTextOption>;
  private imageTextMapping: Record<string, string> = {};

  constructor(
    layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
  ) {
    this.it = layer.property.imageText!;
  }

  async create(keyPrefix: string): Promise<IFormItem> {
    await this.createMapping();

    const key = keyPrefix + "_input";
    const it = this.it;

    // 应用默认值
    if (it.defaultValue) {
      it.__char_urls = this.generateUrls(it.defaultValue);
    }

    // 生成自定义正则
    const customRegex = this.createRegex(Object.keys(this.imageTextMapping).join(""));

    return {
      key,
      type: "input",
      placeholder: it.placeholder,
      input: {
        limit: it.limit || undefined,
        remark: it.remark,
        allowEmoji: true,
        customRegex,
      },
      updateLayer: (value: string) => {
        it.__value = value;
        if (!value && it.defaultValue) {
          value = it.defaultValue;
        }

        if (value) {
          it.__char_urls = this.generateUrls(value);
        } else {
          it.__char_urls = [];
        }
      },
    };
  }

  private async createMapping() {
    const categoryId = this.it.clipartCategoryId;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.CLIPART_CATEGORY,
    );
    const options = category.list;
    if (options) {
      this.imageTextMapping = options.reduce((acc: Record<string, string>, curr) => {
        if (curr.name && curr.image_url && curr.name.length === 1) {
          acc[curr.name.toLowerCase()] = curr.image_url;
        }
        return acc;
      }, {});
    }
  }

  private createRegex(chars: string) {
    // 对特殊字符进行转义
    const escapedChars = chars.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`[^${escapedChars}]`, "gi"); // 忽略大小写
  }

  private generateUrls(value: string) {
    value = value.toString().toLowerCase();
    return Array.from(value)
      .map((c) => this.imageTextMapping[c])
      .filter((url) => url);
  }
}
