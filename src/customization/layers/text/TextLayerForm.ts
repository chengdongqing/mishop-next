import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import { ColorOption, TextInputType } from "@pod/enums/layer";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import {
  getLetterSpacing,
  getTextTransform,
  transformText,
} from "@pod/utils/artwork/textLayerUtils";
import { EMPTY_IMAGE } from "@pod/utils/common";
import { getShowType, handleMultipleControl, loadResourceCategory } from "@pod/utils/resource";
import { loadFont, measureText } from "@pod/utils/text";
import Decimal from "decimal.js";
import { material } from "@pod/utils/artwork/material";
import { cloneDeep } from "lodash";
import { RefObject } from "react";

export class TextLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly group: IFormGroup;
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
    private currencySymbol: string,
    private direction: string,
  ) {
    this.keyPrefix = layer.id + "_1";
    this.property = layer.property;

    // 是否共享图层
    if (layer.property.base_text?.option === 2 && layer.property.anotherLayer?.layer) {
      this.withSharedLayer = true;
      this.handleLayerSharing(layers);
    }
    this.sharedLayerIds = this.collectSharedLayerIds();

    const it = layer.property.individuation_text;

    // 表单标题
    this.label = it?.title || layer.title;

    // 是否必填
    this.isRequired = !!it?.requiredOn;

    this.group = this.initializeGroup();
  }

  private handleLayerSharing(layers: IArtworkLayer[]) {
    const property = this.property;
    const targetLayer = layers.find((item) => {
      return item.layer_id === property.anotherLayer?.layer;
    });
    if (targetLayer) {
      if (targetLayer.property.individuation_text) {
        property.individuation_text = cloneDeep(targetLayer.property.individuation_text);

        // 处理共享后的初始自动缩放
        if (property.base_text?.scaleOn && property.base_text.fixedWidth) {
          const tools = this.layer.tools;
          let value =
            tools.text === property.base_text.text
              ? tools.text!
              : transformText(tools.text!, property.individuation_text.inputParse);
          // 获取最终的文本，可能会有前后缀
          const it = property.individuation_text;
          if (it?.presuffixAuto) {
            value = (it.frontText || "") + value + (it.suffixText || "");
          }
          const { width } = measureText(value, tools.fontSize!, tools.fontFamily!, {
            letterSpacing: getLetterSpacing(tools),
          });
          tools.__width = width;
          if (width > 20) {
            const fontSize = tools.fontSize! * (property.base_text.fixedWidth / width);
            tools.__fontSize = Math.min(fontSize, tools.fontSize!);
          }
        }
      }
      if (targetLayer.property.condition) {
        property.condition = cloneDeep(targetLayer?.property.condition);
      }
    }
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
      required: this.isRequired,
      label: this.label,
      children: this.formItems,
    };
    this.formGroups.push(group);
    return group;
  }

  /**
   * 收集共享此图层的图层id
   */
  private collectSharedLayerIds() {
    return this.layers
      .filter((item) => {
        return (
          item.type === "text" &&
          item.id !== this.layer.id &&
          item.property.base_text?.option === 2 &&
          item.property.anotherLayer?.layer === this.layer.layer_id
        );
      })
      .map((item) => item.id);
  }

  private addSwitch() {
    const it = this.property.individuation_text;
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

    const it = this.property.individuation_text;
    if (it?.option !== 1) return;

    await this.addInputFormItem();
    if (it?.inputMaterialChangeOn)
      this.addMaterialFormItem(!this.formItems.some((item) => item.type !== "switch"));
    if (it?.inputFontChangeOn) {
      await this.addFontFormItem();
    }
    if (it?.inputColorChangeOn && !it.inputMaterialChangeOn) {
      await this.addColorFormItem();
    }
  }

  private async addInputFormItem() {
    const form = new TextInputForm(
      this.layer,
      this.layers,
      this.groups,
      this.sharedLayerIds,
      this.group,
      this.currencySymbol,
      this.direction,
    );
    const formItem = form.create(this.keyPrefix + 1);
    if (formItem) {
      this.formItems.push(formItem);
    }
  }

  private async addFontFormItem() {
    const form = new TextFontForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
      this.sharedLayerIds,
    );
    const formGroup = await form.create(this.keyPrefix, this.withSharedLayer);
    if (formGroup) this.formGroups.push(formGroup);
  }

  private async addColorFormItem() {
    const form = new TextColorForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
      this.sharedLayerIds,
    );
    const formGroup = await form.create(this.keyPrefix, this.withSharedLayer);
    if (formGroup) this.formGroups.push(formGroup);
  }

  private addMaterialFormItem(standalone = false) {
    const cfg = this.property.individuation_text!,
      config = cfg.materialSelectCategory;
    const category = this.resourceCategories.find(
      (c) => c.id === config?.value && c.category_type === ResourceCategory.MATERIAL_CATEGORY,
    );
    const options =
      category?.list.filter(
        (option) => option.type === "material" && !!material(option.material),
      ) ?? [];
    if (!options.length) return;
    const selected = options.find((item) => item.id === config?.selectID);
    const layer = this.layer,
      key = standalone ? this.keyPrefix : this.keyPrefix + "4";
    if (selected) layer.tools.material = material(selected.material);
    const formItem: IFormItem = {
      key: key + "_material",
      type: getShowType(Number(category?.type ?? 2), true),
      value: selected?.id ?? null,
      placeholder: category?.json?.placeholder,
      select: {
        options,
        showTooltip:
          category?.json?.switch === true ||
          category?.json?.switch === "true" ||
          category?.json?.switch === "1",
        showThumbnails: category?.json?.showThumbnails ?? "1",
        dropdownMode: Number(category?.type) === 2,
        allowUnselect: true,
      },
      updateLayer: (raw) => {
        const id = typeof raw === "number" ? raw : (raw as IResource | undefined)?.id;
        const chosen = options.find((item) => item.id === id);
        if (chosen) {
          layer.tools.material = material(chosen.material);
          formItem.value = chosen.id;
        } else if (raw == null) {
          delete layer.tools.material;
          formItem.value = null;
        }
      },
    };
    formItem.updateByIndex = (index) => formItem.updateLayer(options[index]);
    if (standalone) {
      this.group.label = cfg.materialTitle || "Material finish";
      this.group.required = false;
      this.formItems.push(formItem);
      return;
    }
    this.formGroups.push({
      key,
      layer,
      withSharedLayer: this.withSharedLayer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: this.property.condition?.layer?.value,
      condition_target_ids: this.property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: this.keyPrefix,
      label: cfg.materialTitle || "Material finish",
      children: [formItem],
    });
  }

  async create() {
    await this.addFormItems();

    if (this.formItems.length) {
      return this.formGroups;
    }
    return [];
  }
}

class TextInputForm {
  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
    private group: IFormGroup,
    private currencySymbol: string,
    private direction: string,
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
        targetFormItem?.updateLayer(value, true);
      });
  }

  create(keyPrefix: string): IFormItem | null {
    const key = keyPrefix + "_input";
    const ivt = this.layer.property.individuation_text!;
    const placeholder = ivt.placeholder;

    switch (ivt.inputType) {
      case TextInputType.NORMAL:
        return {
          key,
          type: "input",
          placeholder,
          input: {
            transform: getTextTransform(ivt.inputParse),
            limit: ivt.inputLimit || undefined,
            prefix: ivt.presuffixAuto ? ivt.frontText : undefined,
            suffix: ivt.presuffixAuto ? ivt.suffixText : undefined,
            remark: ivt.remark,
            allowEmoji: ivt.allowEmoji !== false,
          },
          updateLayer: this.updateText,
        };
      case TextInputType.NUMBER:
        return {
          key,
          type: "numberInput",
          placeholder,
          input: {
            remark: ivt.remark,
            max: ivt.numberMax,
            min: ivt.numberMin,
            limit: ivt.inputLimit || undefined,
          },
          updateLayer: this.updateText,
        };
      case TextInputType.DATE:
        return {
          key,
          type: "date",
          placeholder,
          input: {
            dateFormat: ivt.textDataFormat,
            prefix: ivt.presuffixAuto ? ivt.frontText : undefined,
            suffix: ivt.presuffixAuto ? ivt.suffixText : undefined,
            remark: ivt.remark,
          },
          updateLayer: this.updateText,
        };
      case TextInputType.ENGLISH:
        return {
          key,
          type: "input",
          placeholder,
          input: {
            transform: getTextTransform(ivt.inputParse),
            limit: ivt.inputLimit || undefined,
            prefix: ivt.presuffixAuto ? ivt.frontText : undefined,
            suffix: ivt.presuffixAuto ? ivt.suffixText : undefined,
            remark: ivt.remark,
            allowEmoji: false,
            englishOnly: true,
          },
          updateLayer: this.updateText,
        };
    }

    return null;
  }

  /**
   * 更新文本
   */
  private updateText = async (value: string, stopMultipleControl = false) => {
    const layer = this.layer;
    const { tools, property } = layer;
    const bt = property.base_text;
    const ivt = property.individuation_text;

    // 保存新值
    tools.text = value?.toString() || bt?.text || "";

    // 计算价格
    if (ivt?.priceOn) {
      this.group.extra = this.calculatePrice(value);
    }

    // 获取最终的文本，可能会有前后缀
    value =
      tools.text === bt?.text ||
      (ivt?.inputType !== TextInputType.NORMAL && ivt?.inputType !== TextInputType.ENGLISH)
        ? tools.text
        : // 大小写转换
          transformText(value, ivt?.inputParse);
    if (ivt?.presuffixAuto) {
      value = (ivt.frontText || "") + value + (ivt.suffixText || "");
    }

    // 处理自动缩放
    if (bt?.scaleOn && bt.fixedWidth) {
      const { width } = measureText(value, tools.fontSize!, tools.fontFamily!, {
        letterSpacing: getLetterSpacing(tools),
      });
      tools.__width = width;

      if (bt.fixedWidth < width) {
        tools.__fontSize = tools.fontSize! * (bt.fixedWidth / width);
      } else {
        tools.__fontSize = tools.fontSize;
      }
    }

    // 处理多重控制
    if (!stopMultipleControl) {
      handleMultipleControl({
        layer,
        text: tools.text,
        layers: this.layers,
        groups: this.groups.current,
        type: "text",
      });
    }

    // 处理图层共享(默认文本不共享)
    const text = tools.text === bt?.text ? "" : tools.text;
    this.updateSharedLayer(text);
  };

  private calculatePrice(text: string): string | undefined {
    const ivt = this.layer.property.individuation_text!;
    if (!text || !ivt.priceOn) {
      return undefined;
    }

    // 计算总字符数量
    const charCount = text
      .toString()
      .split("")
      .filter((item) => item.trim()).length;

    // 字符数量小于等于免费的数量则不计算
    if (charCount > (ivt.characterFreeLimit ?? 0)) {
      // 计算收费的字符数量
      const payableCharCount = charCount - (ivt.characterFreeLimit ?? 0);

      // 计算价格
      const payablePrice = new Decimal(ivt.characterPrice ?? 0).mul(payableCharCount).toNumber();

      const currencySymbol =
        window.phpData?.currency_curr.currency_symbol ||
        window.phpData?.currency_symbol ||
        this.currencySymbol;
      const decimal = new Decimal(payablePrice).mul(
        window.phpData?.currency_curr.exchange_rate || 1,
      );
      const sum = decimal.isInteger() ? decimal.toNumber() : decimal.toFixed(2);

      return payablePrice
        ? ` (+${this.direction === "rtl" ? sum + normalizeCurrencyDisplaySymbol(currencySymbol) : normalizeCurrencyDisplaySymbol(currencySymbol) + sum})`
        : undefined;
    }
    return undefined;
  }
}

class TextFontForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
  ) {}

  private async createOptions() {
    const categoryId = this.layer.property.individuation_text?.fontSelectCategory?.value;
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
        targetFormItem?.updateLayer(res, true);
      });
  }

  async create(keyPrefix: string, withSharedLayer: boolean): Promise<IFormGroup> {
    await this.createOptions();

    const options = this.options;
    const key = keyPrefix + 2;
    const layer = this.layer;
    const { tools, property } = layer;
    const ivt = property.individuation_text;

    tools.__fontFamily = tools.fontFamily;
    tools.__fontUrl = tools.fontUrl;

    const defaultValue = ivt?.fontSelectCategory?.selectID;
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
      withSharedLayer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: property.condition?.layer?.value,
      condition_target_ids: property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: keyPrefix,
      label: ivt?.fontTitle || "Select a Font",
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

            this.updateSharedLayer(res);
          },
        },
      ],
    };
  }

  private async fitFontSize() {
    const { tools, property } = this.layer;
    const bt = property.base_text;
    const ivt = property.individuation_text;

    let value = tools.text || property.base_text?.text || "";
    value = transformText(value, ivt?.inputParse);
    if (ivt?.presuffixAuto) {
      value = (ivt.frontText || "") + value + (ivt.suffixText || "");
    }

    // 加载字体
    await loadFont(tools.fontFamily!, tools.fontUrl!);

    // 处理自动缩放
    if (value && bt?.scaleOn && bt?.fixedWidth) {
      const { width } = measureText(value, tools.fontSize!, tools.fontFamily!, {
        letterSpacing: getLetterSpacing(tools),
      });
      if (bt.fixedWidth < width) {
        tools.__fontSize = tools.fontSize! * (bt.fixedWidth / width);
      } else {
        tools.__fontSize = tools.fontSize;
      }
    }
  }
}

class TextColorForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;
  private readonly ivt: Partial<IArtworkLayerProperty>["individuation_text"];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private sharedLayerIds: number[],
  ) {
    this.ivt = layer.property.individuation_text;
  }

  private async createOptions() {
    const ivt = this.ivt;
    if (
      !(ivt?.colorOption === ColorOption.COLOR_CATEGORY && ivt.colorSelectCategory?.value) &&
      !(ivt?.colorOption === ColorOption.MULTICOLOR_CATEGORY && ivt.multicolorSelectCategory?.value)
    ) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      (ivt?.colorOption === ColorOption.COLOR_CATEGORY
        ? ivt.colorSelectCategory?.value
        : ivt.multicolorSelectCategory?.value) ?? 0,
      ivt?.colorOption === ColorOption.COLOR_CATEGORY
        ? ResourceCategory.COLOR_CATEGORY
        : ResourceCategory.MULTICOLOR_CATEGORY,
    );
    if (category?.list) {
      if (ivt.colorOption === ColorOption.MULTICOLOR_CATEGORY) {
        category.list.forEach((item) => {
          if (!item.color && !item.thumb_image_url) {
            item.thumb_image_url = EMPTY_IMAGE;
          }
        });
      }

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
  private updateSharedLayer(value: IResource | string) {
    if (!this.sharedLayerIds.length) {
      return;
    }

    this.groups.current
      .filter((item) => this.sharedLayerIds.includes(item.layerId))
      .forEach((item) => {
        const targetFormItem = item.children.find((item) => {
          return item.key.endsWith("color");
        });
        targetFormItem?.updateLayer(value, true);
      });
  }

  async create(keyPrefix: string, withSharedLayer: boolean): Promise<IFormGroup> {
    await this.createOptions();
    const options = this.options;
    const ivt = this.ivt;

    const key = keyPrefix + 3;
    const layer = this.layer;
    const { tools, property } = layer;
    const children: IFormItem[] = [];

    switch (ivt?.colorOption) {
      case ColorOption.COLOR_CATEGORY:
        tools.__fill = tools.fill;

        const defaultValue = ivt?.colorSelectCategory?.selectID;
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
          updateByIndex(index: number) {
            this.updateLayer(options[index], true);
          },
          updateLayer: (res: IResource, stopMultipleControl = false) => {
            if (!res) {
              tools.fill = tools.__fill;
            } else {
              tools.fill = res.color;
            }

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
        break;
      case ColorOption.MULTICOLOR_CATEGORY:
        tools.__fill = tools.fill;

        const defaultValue1 = ivt?.multicolorSelectCategory?.selectID;
        if (defaultValue1) {
          const option = options.find((item) => item.id === defaultValue1);
          if (option) {
            tools.fill = option.color;
          }
        }

        children.push({
          key: key + "_color",
          type: this.showType,
          placeholder: this.placeholder,
          value: defaultValue1,
          select: {
            options,
            showTooltip: this.showTooltip,
            showThumbnails: this.showThumbnails,
            dropdownMode: this.dropdownMode,
            allowUnselect: false,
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
      label: ivt?.colorTitle || "Select a Color",
      children,
    };
  }
}
