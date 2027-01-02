import { fitWrappedText } from "@pod/utils/artwork/text-resize-layout";
import { ColorOption } from "@pod/enums/layer";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { getTextTransform, transformText } from "@pod/utils/artwork/textLayerUtils";
import { getShowType, handleMultipleControl, loadResourceCategory } from "@pod/utils/resource";
import { loadFont } from "@pod/utils/text";
import { RefObject } from "react";

export class ParagraphLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];
  private readonly formGroups: IFormGroup[] = [];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private langData: ILanguagePack | undefined,
  ) {
    this.keyPrefix = layer.id + "_1";
    this.property = layer.property;

    const it = layer.property.individuation_paragraph;

    // 表单标题
    this.label = it?.title || layer.title;

    // 是否必填
    this.isRequired = !!it?.requiredOn;

    this.initializeGroup();
  }

  private initializeGroup() {
    this.formGroups.push({
      key: this.keyPrefix,
      layer: this.layer,
      layerId: this.layer.id,
      layer_id: this.layer.layer_id,
      condition_layer_id: this.property.condition?.layer?.value,
      condition_target_ids: this.property.condition?.layer?.valueTargetIds,
      required: this.isRequired,
      label: this.label,
      children: this.formItems,
    });
  }

  private addSwitch() {
    const it = this.property.individuation_paragraph;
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

    const it = this.property.individuation_paragraph;
    if (it?.option === 0) {
      return;
    }

    await this.addInputFormItem();
    if (it?.inputFontChangeOn) {
      await this.addFontFormItem();
    }
    if (it?.inputColorChangeOn) {
      await this.addColorFormItem();
    }
  }

  private async addInputFormItem() {
    const form = new ParagraphInputForm(this.layer, this.layers, this.groups);
    const formItem = form.create(this.keyPrefix + 1);
    if (formItem) {
      this.formItems.push(formItem);
    }
  }

  private async addFontFormItem() {
    const form = new ParagraphFontForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
    );
    const formGroup = await form.create(this.keyPrefix);
    if (formGroup) this.formGroups.push(formGroup);
  }

  private async addColorFormItem() {
    const form = new ParagraphColorForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
    );
    const formGroup = await form.create(this.keyPrefix);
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

class ParagraphInputForm {
  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
  ) {}

  create(keyPrefix: string): IFormItem | null {
    const key = keyPrefix + "_input";
    const { tools, property } = this.layer;
    const it = property.individuation_paragraph!;

    return {
      key,
      type: "textarea",
      placeholder: it.placeholder,
      input: {
        transform: getTextTransform(it.inputParse),
        limit: it.inputLimit || undefined,
        lineLimit: it.inputLineLimit || undefined,
        prefix: it.presuffixAuto ? it.frontText : undefined,
        suffix: it.presuffixAuto ? it.suffixText : undefined,
        remark: it.remark,
        allowEmoji: it.allowEmoji !== false,
      },
      updateLayer: (value: string, stopMultipleControl = false) => {
        tools.text = value || property.base_paragraph?.text || "";

        const ivp = property.individuation_paragraph;
        // 获取最终的文本，可能会有前后缀
        value =
          tools.text === property.base_paragraph?.text
            ? tools.text
            : transformText(value, ivp?.inputParse);
        if (ivp?.presuffixAuto) {
          value = (ivp.frontText || "") + value + (ivp.suffixText || "");
        }

        // 计算字体大小
        tools.__fontSize = fitWrappedText(this.layer, tools, tools.fontSize!, undefined, value);

        // 处理多重控制
        if (!stopMultipleControl) {
          handleMultipleControl({
            layer: this.layer,
            text: tools.text,
            layers: this.layers,
            groups: this.groups.current,
            type: "text",
          });
        }
      },
    };
  }
}

class ParagraphFontForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;
  private readonly ivp: Partial<IArtworkLayerProperty>["individuation_paragraph"];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
  ) {
    this.ivp = layer.property.individuation_paragraph;
  }

  private async createOptions() {
    const categoryId = this.ivp?.fontSelectCategory?.value;
    if (categoryId === undefined || categoryId === null) {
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

  async create(keyPrefix: string) {
    await this.createOptions();
    const options = this.options;
    const ivp = this.ivp;

    const key = keyPrefix + 2;
    const layer = this.layer;
    const { tools, property } = layer;

    tools.__fontFamily = tools.fontFamily;
    tools.__fontUrl = tools.fontUrl;

    const defaultValue = ivp?.fontSelectCategory?.selectID;
    if (defaultValue) {
      const option = options.find((item) => item.id === defaultValue);
      if (option) {
        tools.fontFamily = option.name;
        tools.fontUrl = option.image_url;

        await this.fitFontSize();
      }
    }

    return {
      key,
      layer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: property.condition?.layer?.value,
      condition_target_ids: property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: keyPrefix,
      label: ivp?.fontTitle || "Select a Font",
      children: [
        {
          key: key + "_font",
          type: this.showType,
          value: defaultValue,
          select: {
            options,
            showTooltip: this.showTooltip,
            showThumbnails: this.showThumbnails,
            placeholder: this.placeholder,
            dropdownMode: this.dropdownMode,
          },
          updateByIndex(index: number) {
            this.updateLayer(options[index], true);
          },
          updateLayer: async (res: IResource, stopMultipleControl = false) => {
            if (!res) {
              tools.fontFamily = tools.__fontFamily;
              tools.fontUrl = tools.__fontUrl;
            } else {
              tools.fontFamily = res.name;
              tools.fontUrl = res.image_url;
            }

            await this.fitFontSize();

            if (!stopMultipleControl) {
              handleMultipleControl({
                layer,
                options,
                res,
                layers: this.layers,
                groups: this.groups.current,
                type: "font",
              });
            }
          },
        },
      ],
    };
  }

  private async fitFontSize() {
    const { tools, property } = this.layer;
    const ivp = this.ivp;

    let value = tools.text || property.base_paragraph?.text || "";
    value = transformText(value, ivp?.inputParse);
    if (ivp?.presuffixAuto) {
      value = (ivp.frontText || "") + value + (ivp.suffixText || "");
    }

    // 加载字体
    await loadFont(tools.fontFamily!, tools.fontUrl!);

    // 重新计算字体大小
    tools.__fontSize = fitWrappedText(this.layer, tools, tools.fontSize!, undefined, value);
  }
}

class ParagraphColorForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;
  private readonly ivp: Partial<IArtworkLayerProperty>["individuation_paragraph"];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
  ) {
    this.ivp = layer.property.individuation_paragraph;
  }

  private async createOptions() {
    const ivp = this.ivp;
    if (ivp?.colorOption !== ColorOption.COLOR_CATEGORY || !ivp.colorSelectCategory) {
      return;
    }
    const categoryId = ivp?.colorSelectCategory?.value;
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

  async create(keyPrefix: string) {
    await this.createOptions();

    const options = this.options;
    const ivp = this.layer.property.individuation_paragraph;

    const key = keyPrefix + 3;
    const layer = this.layer;
    const { tools, property } = layer;
    const tint = (value: string | undefined) => {
      if (
        property.fixedMaterial?.enabled &&
        tools.material &&
        typeof value === "string" &&
        /^#[0-9a-f]{6}$/i.test(value)
      )
        tools.material.color = value;
    };
    const children: IFormItem[] = [];

    switch (ivp?.colorOption) {
      case ColorOption.COLOR_CATEGORY:
        tools.__fill = tools.material?.color ?? tools.fill;

        const defaultValue = ivp?.colorSelectCategory?.selectID;
        if (defaultValue) {
          const color = options.find((item) => item.id === defaultValue)?.color;
          if (color) {
            tools.fill = color;
            tint(color);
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
          updateByIndex(index: number) {
            this.updateLayer(options[index], true);
          },
          updateLayer: (res: IResource, stopMultipleControl = false) => {
            if (!res) {
              tools.fill = tools.__fill;
              tint(tools.__fill);
              return;
            }

            tools.fill = res.color;
            tint(res.color);

            if (!stopMultipleControl) {
              handleMultipleControl({
                layer,
                options,
                res,
                layers: this.layers,
                groups: this.groups.current,
                type: "color",
              });
            }
          },
        });
        break;
      case ColorOption.COLOR_PICKER:
        children.push({
          key: key + "_color",
          type: "color",
          value: tools.material?.color ?? tools.fill,
          defaultValue: tools.material?.color ?? tools.fill,
          updateLayer: (value: string) => {
            tools.fill = value;
            tint(value);
          },
        });
    }

    return {
      key,
      layer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: property.condition?.layer?.value,
      condition_target_ids: property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: keyPrefix,
      label: ivp?.colorTitle || "Select a Color",
      children,
    };
  }
}
