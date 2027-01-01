import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { getShowType, loadResourceCategory } from "@pod/utils/resource";
import { autoFitFontSize, loadFont } from "@pod/utils/text";
import { spectrumOptionName } from "./spectrum";
import Decimal from "decimal.js";

export class NeonLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly group: IFormGroup;
  private readonly formItems: IFormItem[] = [];
  private readonly formGroups: IFormGroup[] = [];
  private readonly property: Partial<IArtworkLayerProperty>;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private currencySymbol: string,
    private direction: string,
  ) {
    this.keyPrefix = layer.id + "_1";
    this.property = layer.property;

    const neon = layer.property.neon;

    // 表单标题
    this.label = neon?.title || layer.title;

    // 是否必填
    this.isRequired = !!neon?.requiredOn;

    this.group = this.initializeGroup();
  }

  private initializeGroup() {
    const group = {
      key: this.keyPrefix,
      layer: this.layer,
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

  private async addFormItems() {
    const neon = this.property.neon;

    this.addInputFormItem();
    if (neon?.inputFontChangeOn) {
      await this.addFontFormItem();
    }
    if (neon?.inputColorChangeOn) {
      await this.addColorFormItem();
    }
  }

  private addInputFormItem() {
    const form = new NeonInputForm(this.layer, this.group, this.currencySymbol, this.direction);
    const formItem = form.create(this.keyPrefix + 1);
    if (formItem) this.formItems.push(formItem);
  }

  private async addFontFormItem() {
    const form = new NeonFontForm(this.layer, this.resourceCategories);
    const formGroup = await form.create(this.keyPrefix);
    if (formGroup) this.formGroups.push(formGroup);
  }

  private async addColorFormItem() {
    const form = new NeonColorForm(this.layer);
    const formGroup = await form.create(this.keyPrefix, this.currencySymbol, this.direction);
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

class NeonInputForm {
  constructor(
    private layer: IArtworkLayer,
    private group: IFormGroup,
    private currencySymbol: string,
    private direction: string,
  ) {}

  create(keyPrefix: string): IFormItem | null {
    const key = keyPrefix + "_input";
    const { tools, property } = this.layer;
    const neon = property.neon!;
    const placeholder = neon.placeholder;

    return {
      key,
      type: "textarea",
      placeholder,
      input: {
        limit: neon.inputLimit || undefined,
        remark: neon.remark,
        allowEmoji: true,
        minRows: 1,
      },
      updateLayer: async (value: string) => {
        tools.text = value || neon.text || "";

        // 计算价格
        if (neon.priceOn && neon.characterPriceOn) {
          this.group.extra = this.calculatePrice(value);
        }

        // 加载字体
        await loadFont(tools.fontFamily!, tools.fontUrl!);

        // 计算字体大小
        tools.__fontSize = autoFitFontSize(tools.text, {
          currentFontSize: tools.__fontSize,
          maxFontSize: tools.fontSize!,
          fontFamily: tools.fontFamily,
          lineHeight: tools.lineHeight,
          containerWidth: tools.width,
          containerHeight: tools.height,
          strokeWidth: tools.strokeEnable ? tools.strokeWidth : undefined,
        });
      },
    };
  }

  private calculatePrice(text: string): string | undefined {
    const neon = this.layer.property.neon!;
    if (!text || !neon.priceOn || !neon.characterPriceOn) {
      return undefined;
    }

    // 计算总字符数量
    const charCount = text
      .toString()
      .split("")
      .filter((item) => item.trim()).length;

    // 字符数量小于等于免费的数量则不计算
    if (charCount > (neon.characterFreeLimit ?? 0)) {
      // 计算收费的字符数量
      const payableCharCount = charCount - (neon.characterFreeLimit ?? 0);

      // 计算价格
      const payablePrice = new Decimal(neon.characterPrice ?? 0).mul(payableCharCount).toNumber();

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

class NeonFontForm {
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
    const categoryId = this.layer.property.neon?.fontCategory;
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

  async create(keyPrefix: string): Promise<IFormGroup> {
    await this.createOptions();

    const options = this.options;
    const key = keyPrefix + 2;
    const layer = this.layer;
    const { tools, property } = layer;
    const { neon } = property;

    tools.__fontFamily = tools.fontFamily;
    tools.__fontUrl = tools.fontUrl;

    const defaultValue = neon?.fontDefaultId;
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
      label: neon?.fontTitle || "Select a Font",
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
          updateLayer: async (res: IResource) => {
            if (!res) {
              tools.fontFamily = tools.__fontFamily;
              tools.fontUrl = tools.__fontUrl;
            } else {
              tools.fontFamily = res.name;
              tools.fontUrl = res.image_url;
            }

            await this.fitFontSize();
          },
        },
      ],
    };
  }

  private async fitFontSize() {
    const { tools } = this.layer;

    // 加载字体
    await loadFont(tools.fontFamily!, tools.fontUrl!);

    // 重新计算字体大小
    tools.__fontSize = autoFitFontSize(tools.text!, {
      currentFontSize: tools.__fontSize,
      maxFontSize: tools.fontSize!,
      fontFamily: tools.fontFamily,
      lineHeight: tools.lineHeight,
      containerWidth: tools.width,
      containerHeight: tools.height,
      strokeWidth: tools.strokeEnable ? tools.strokeWidth : undefined,
    });
  }
}

class NeonColorForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(private layer: IArtworkLayer) {}

  private async createOptions(currencySymbol: string, direction: string) {
    const neon = this.layer.property.neon!;
    let options = neon.colors!;

    options = options.map((item) => {
      let suffix = "";
      if (neon.priceOn && neon.colorPriceOn && neon.colorPriceMap) {
        const price = neon.colorPriceMap![item.id] ?? 0;
        currencySymbol =
          window.phpData?.currency_curr.currency_symbol ||
          window.phpData?.currency_symbol ||
          currencySymbol;
        const decimal = new Decimal(price).mul(window.phpData?.currency_curr.exchange_rate || 1);
        const sum = decimal.isInteger() ? decimal.toNumber() : decimal.toFixed(2);
        suffix = price
          ? ` +${direction === "rtl" ? sum + normalizeCurrencyDisplaySymbol(currencySymbol) : normalizeCurrencyDisplaySymbol(currencySymbol) + sum}`
          : "";
      }

      const name = spectrumOptionName(item);

      return {
        ...item,
        name: name + suffix,
        origin_name: name,
      };
    });

    this.options = options as IResource[];

    const type = 1;
    this.showType = getShowType(type, true);
  }

  async create(keyPrefix: string, currencySymbol: string, direction: string): Promise<IFormGroup> {
    await this.createOptions(currencySymbol, direction);

    const options = this.options;

    const key = keyPrefix + 3;
    const layer = this.layer;
    const { tools, property } = layer;
    const neon = property.neon!;
    const children: IFormItem[] = [];

    if (!neon.__colorCategory) {
      neon.__colorCategory = neon.colorCategory;
    }
    if (!tools.__fill) {
      tools.__fill = tools.stroke;
    }

    children.push({
      key: key + "_color",
      type: this.showType,
      placeholder: this.placeholder,
      value: neon.colorCategory,
      select: {
        options,
        showTooltip: this.showTooltip,
        showThumbnails: this.showThumbnails,
        dropdownMode: this.dropdownMode,
        allowUnselect: false,
      },
      updateLayer: (res: IResource) => {
        neon.colorCategory = res?.id ?? neon.__colorCategory;
        const color = res?.color || tools.__fill;

        tools.stroke = color;
        tools.shadowColor = color;
      },
    });

    return {
      key,
      layer,
      layerId: layer.id,
      layer_id: layer.layer_id,
      condition_layer_id: property.condition?.layer?.value,
      condition_target_ids: property.condition?.layer?.valueTargetIds,
      required: false,
      depKey: keyPrefix,
      label: property.neon?.colorTitle || "Select a Color",
      children,
    };
  }
}
