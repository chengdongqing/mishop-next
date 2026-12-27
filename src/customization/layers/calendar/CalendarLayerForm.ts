import { ColorOption } from "@pod/enums/layer";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { getShowType, loadResourceCategory } from "@pod/utils/resource";
import { cloneDeep } from "lodash";
import { RefObject } from "react";

export class CalendarLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly formItems: IFormItem[] = [];
  private readonly formGroups: IFormGroup[] = [];
  private readonly sharedLayerIds: number[] = [];
  private readonly property: Partial<IArtworkLayerProperty>;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private langData: ILanguagePack | undefined,
  ) {
    this.keyPrefix = layer.id + "_1";
    this.property = layer.property;

    // 是否共享图层
    if (layer.property.calendar?.option === 2 && layer.property.anotherLayer?.layer) {
      this.withSharedLayer = true;
      this.handleLayerSharing(layers);
    }
    this.sharedLayerIds = this.collectSharedLayerIds();

    const ca = layer.property.calendar;

    // 表单标题
    this.label = ca?.title || layer.title;

    // 是否必填
    this.isRequired = !!ca?.requiredOn;

    this.initializeGroup();
  }

  private handleLayerSharing(layers: IArtworkLayer[]) {
    const property = this.property;
    const targetLayer = layers.find((item) => {
      return item.layer_id === property.anotherLayer?.layer;
    });
    if (targetLayer) {
      if (targetLayer.property.calendar) {
        property.calendar = cloneDeep({
          ...targetLayer.property.calendar,
          selectedDate: property.calendar?.selectedDate,
          __selectedDate: undefined,
          option: property.calendar?.option,
        });
      }
      if (targetLayer.property.condition) {
        property.condition = cloneDeep(targetLayer?.property.condition);
      }
    }
  }

  private initializeGroup() {
    this.formGroups.push({
      key: this.keyPrefix,
      layer: this.layer,
      withSharedLayer: this.withSharedLayer,
      layerId: this.layer.id,
      layer_id: this.layer.layer_id,
      condition_layer_id: this.property.condition?.layer?.value,
      condition_target_ids: this.property.condition?.layer?.valueTargetIds,
      required: this.isRequired,
      label: this.label,
      children: this.formItems,
    });
  }

  /**
   * 收集共享此图层的图层id
   */
  private collectSharedLayerIds() {
    return this.layers
      .filter((item) => {
        return (
          item.type === "calendar" &&
          item.id !== this.layer.id &&
          item.property.calendar?.option === 2 &&
          item.property.anotherLayer?.layer === this.layer.layer_id
        );
      })
      .map((item) => item.id);
  }

  private addSwitch() {
    const it = this.property.calendar;
    if (!it?.layerToggleOn) {
      return;
    }

    const defaultChecked = it?.layerDefaultEnable;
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

    if (!this.property.calendar?.personalization) {
      return;
    }

    this.addInputFormItem();
    if (this.property.calendar?.inputFontChangeOn) {
      await this.addFontFormItem();
    }
    if (this.property.calendar?.inputColorChangeOn) {
      await this.addColorFormItem();
    }
  }

  private addInputFormItem() {
    const form = new CalendarInputForm(this.layer, this.groups, this.sharedLayerIds);
    const formItem = form.create(this.keyPrefix + 1);
    if (formItem) this.formItems.push(formItem);
  }

  private async addFontFormItem() {
    const form = new CalendarFontForm(
      this.layer,
      this.resourceCategories,
      this.groups,
      this.sharedLayerIds,
    );
    const formGroup = await form.create(this.keyPrefix, this.withSharedLayer);
    if (formGroup) this.formGroups.push(formGroup);
  }

  private async addColorFormItem() {
    const form = new CalendarColorForm(
      this.layer,
      this.resourceCategories,
      this.groups,
      this.sharedLayerIds,
    );
    const formGroup = await form.create(this.keyPrefix, this.withSharedLayer);
    if (formGroup) this.formGroups.push(formGroup);
  }

  async create() {
    await this.addFormItems();

    if (this.formItems.length) {
      return this.formGroups;
    }
    return [];
  }
}

class CalendarInputForm {
  constructor(
    private layer: IArtworkLayer,
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
  ) {}

  /**
   * 更新共享的图层
   */
  private updateSharedLayer(value: string) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("input");
        });

        targetFormItem?.updateLayer(value);
      });
  }

  create(keyPrefix: string): IFormItem | null {
    const key = keyPrefix + "_input";

    const calendar = this.layer.property.calendar!;
    if (!calendar.__selectedDate) {
      calendar.__selectedDate = calendar.selectedDate;
    }

    return {
      key,
      type: "date",
      input: {
        dateFormat: "YYYY-MM-DD",
      },
      updateLayer: (value: string | undefined) => {
        calendar.selectedDate = value || calendar.__selectedDate;

        this.updateSharedLayer(value ?? "");
      },
    };
  }
}

class CalendarFontForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
  ) {}

  private async createOptions() {
    const categoryId = this.layer.property.calendar?.fontSelectCategory?.value;

    if (!categoryId) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.FONT_CATEGORY,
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

  /**
   * 更新共享的图层
   */
  private updateSharedLayer(res: IResource) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("font");
        });
        targetFormItem?.updateLayer(res);
      });
  }

  async create(keyPrefix: string, withSharedLayer: boolean): Promise<IFormGroup> {
    await this.createOptions();

    const options = this.options;
    const key = keyPrefix + 2;
    const layer = this.layer;
    const { tools, property } = layer;

    tools.__fontFamily = tools.fontFamily;
    tools.__fontUrl = tools.fontUrl;

    const defaultValue = property.calendar?.fontSelectCategory?.selectID;
    if (defaultValue) {
      const option = options.find((item) => item.id === defaultValue);
      if (option) {
        tools.fontFamily = option.name;
        tools.fontUrl = option.image_url;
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
      label: property.calendar?.fontTitle || "Select a Font",
      children: [
        {
          key: key + "_font",
          type: this.showType,
          placeholder: this.placeholder,
          value: defaultValue,
          select: {
            options,
            showTooltip: this.showTooltip,
            showThumbnails: this.showThumbnails,
            dropdownMode: this.dropdownMode,
          },
          updateLayer: (res: IResource) => {
            if (!res) {
              tools.fontFamily = tools.__fontFamily;
              tools.fontUrl = tools.__fontUrl;
            } else {
              tools.fontFamily = res.name;
              tools.fontUrl = res.image_url;

              // 额外确保字体同时应用到全局工具属性
              layer.tools.fontFamily = res.name;
              layer.tools.fontUrl = res.image_url;
            }

            this.updateSharedLayer(res);
          },
        },
      ],
    };
  }
}

class CalendarColorForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "colorSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;
  private calendar: Partial<IArtworkLayerProperty>["calendar"];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
  ) {
    this.calendar = layer.property.calendar;
  }

  private async createOptions() {
    const calendar = this.calendar;
    if (calendar?.colorOption !== ColorOption.COLOR_CATEGORY || !calendar.colorSelectCategory) {
      return;
    }
    const categoryId = calendar?.colorSelectCategory?.value;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.COLOR_CATEGORY,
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

  /**
   * 更新共享的图层
   */
  private updateSharedLayer(value: string | IResource) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("color");
        });
        targetFormItem?.updateLayer(value);
      });
  }

  async create(keyPrefix: string, withSharedLayer: boolean): Promise<IFormGroup> {
    await this.createOptions();
    const options = this.options;
    const calendar = this.calendar;

    const key = keyPrefix + 3;
    const layer = this.layer;
    const { tools, property } = layer;
    const children: IFormItem[] = [];

    switch (calendar?.colorOption) {
      case ColorOption.COLOR_CATEGORY:
        tools.__fill = tools.fill;

        const defaultValue = calendar?.colorSelectCategory?.selectID;
        if (defaultValue) {
          const color = options.find((item) => item.id === defaultValue)?.color;
          if (color) {
            tools.fill = color;
          }
        }

        children.push({
          key: key + "_color",
          type: this.showType,
          placeholder: this.placeholder,
          value: defaultValue,
          select: {
            options,
            showTooltip: this.showTooltip,
            showThumbnails: this.showThumbnails,
            dropdownMode: this.dropdownMode,
          },
          updateLayer: (res: IResource) => {
            if (!res) {
              tools.fill = tools.__fill;
            } else {
              tools.fill = res.color;
            }
            this.updateSharedLayer(res);
          },
        });
        break;
      case ColorOption.COLOR_PICKER:
        children.push({
          key: key + "_color",
          type: "color",
          value: tools.fill,
          defaultValue: tools.fill,
          updateLayer: (value: string) => {
            tools.fill = value;
            this.updateSharedLayer(value);
          },
        });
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
      label: calendar?.colorTitle || "Select a Color",
      children,
    };
  }
}
