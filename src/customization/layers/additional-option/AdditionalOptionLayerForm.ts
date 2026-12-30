import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { getShowType, handleMultipleControl, loadResourceCategory } from "@pod/utils/resource";
import Decimal from "decimal.js";
import { RefObject } from "react";

export class AdditionalOptionLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
    private currencySymbol: string,
    private direction: string,
  ) {
    this.keyPrefix = layer.id + "_";
    this.property = layer.property;

    const bo = layer.property.base_option;

    // 表单标题
    this.label = bo?.text || layer.title;

    // 是否必填
    this.isRequired = !!bo?.requiredOn;
  }

  private async addFormItems() {
    const form = new AdditionalOptionForm(
      this.layer,
      this.resourceCategories,
      this.layers,
      this.groups,
    );
    const formItem = await form.create(this.keyPrefix, this.currencySymbol, this.direction);
    if (formItem) this.formItems.push(formItem);
  }

  async create() {
    await this.addFormItems();

    if (this.formItems.length) {
      return [
        {
          key: this.keyPrefix,
          layer: this.layer,
          layerId: this.layer.id,
          layer_id: this.layer.layer_id,
          condition_layer_id: this.property.condition?.layer?.value,
          condition_target_ids: this.property.condition?.layer?.valueTargetIds,
          required: this.isRequired,
          label: this.label,
          children: this.formItems,
        },
      ];
    }
    return [];
  }
}

class AdditionalOptionForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "1";
  private showType: IFormItemType = "imageSelect";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private layers: IArtworkLayer[],
    private groups: RefObject<IFormGroup[]>,
  ) {}

  private async createOptions() {
    const categoryId = this.layer.property.base_option?.category?.value;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.ADDITIONAL_OPTIONS,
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

  async create(keyPrefix: string, currencySymbol: string, direction: string) {
    await this.createOptions();

    const bo = this.layer.property.base_option;
    const priceEnabled = !!bo?.priceOn;
    const options = this.options;
    return {
      key: keyPrefix + "_additional_option",
      type: this.showType,
      value: bo?.category?.valueDefault,
      placeholder: this.placeholder,
      select: {
        options: options.map((item) => {
          const price = priceEnabled
            ? bo?.price?.value.find((item1) => {
                return item1.id === item.id;
              })?.price || 0
            : 0;
          currencySymbol =
            window.phpData?.currency_curr.currency_symbol ||
            window.phpData?.currency_symbol ||
            currencySymbol;
          const decimal = new Decimal(price).mul(window.phpData?.currency_curr.exchange_rate || 1);
          const sum = decimal.isInteger() ? decimal.toNumber() : decimal.toFixed(2);
          const suffix = price
            ? ` +${direction === "rtl" ? sum + normalizeCurrencyDisplaySymbol(currencySymbol) : normalizeCurrencyDisplaySymbol(currencySymbol) + sum}`
            : "";
          return {
            ...item,
            name: item.name + suffix,
          };
        }),
        showTooltip: this.showTooltip,
        showThumbnails: this.showThumbnails,
        dropdownMode: this.dropdownMode,
      },
      updateLayer: (res: IResource, stopMultipleControl = false) => {
        if (!stopMultipleControl) {
          handleMultipleControl({
            layer: this.layer,
            options,
            res,
            layers: this.layers,
            groups: this.groups.current,
          });
        }
      },
    };
  }
}
