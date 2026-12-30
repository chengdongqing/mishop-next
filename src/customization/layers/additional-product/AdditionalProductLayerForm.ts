import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormGroup, IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory, TooltipType } from "@pod/types/resource";
import { getShowType, loadResourceCategory } from "@pod/utils/resource";
import Decimal from "decimal.js";

export class AdditionalProductLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private direction: string,
  ) {
    this.keyPrefix = layer.id + "_";
    this.property = layer.property;

    const bp = layer.property.base_product;

    // 表单标题
    this.label = bp?.text || layer.title;

    // 是否必填
    this.isRequired = !!bp?.requiredOn;
  }

  async create() {
    const group: IFormGroup = {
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

    await this.addFormItems(group);

    if (this.formItems.length) {
      return [group];
    }
    return [];
  }

  private async addFormItems(group: IFormGroup) {
    const form = new AdditionalProductForm(this.layer, this.resourceCategories, group);
    const formItem = await form.create(this.keyPrefix, this.direction);
    if (formItem) this.formItems.push(formItem);
  }
}

class AdditionalProductForm {
  private options: IResource[] = [];
  private showTooltip: boolean = true;
  private showThumbnails: string = "0";
  private showType: IFormItemType = "imageSelect";
  private tooltipType: TooltipType = "0";
  private dropdownMode: boolean = false;
  private placeholder?: string;

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private group: IFormGroup,
  ) {}

  async create(keyPrefix: string, direction: string) {
    await this.createOptions();

    const bp = this.layer.property.base_product;
    const options = this.options;

    if (bp?.category?.valueDefault) {
      const res = options.find((o) => o.id === bp.category?.valueDefault);
      if (res) {
        this.group.extra = this.calculatePrice(res.sku_price, res.currency_symbol, direction);
      }
    }

    return {
      key: keyPrefix + "_additional_product",
      type: this.showType,
      value: bp?.category?.valueDefault,
      placeholder: this.placeholder,
      select: {
        options: options.map((item) => {
          const price = this.calculatePrice(item.sku_price, item.currency_symbol, direction);

          return {
            ...item,
            name: item.name + price,
          };
        }),
        showTooltip: this.showTooltip,
        showThumbnails: this.showThumbnails,
        tooltipType: this.tooltipType,
        dropdownMode: this.dropdownMode,
      },
      updateLayer: (res: IResource) => {
        if (res) {
          this.group.extra = this.calculatePrice(res.sku_price, res.currency_symbol, direction);
        } else {
          this.group.extra = undefined;
        }
      },
    };
  }

  private calculatePrice(
    sku_price: string | undefined,
    currencySymbol: string = "",
    direction: string,
  ) {
    const price = sku_price || 0;
    currencySymbol =
      window.phpData?.currency_curr.currency_symbol ||
      window.phpData?.currency_symbol ||
      currencySymbol;
    const decimal = new Decimal(price).mul(window.phpData?.currency_curr.exchange_rate || 1);
    const sum = decimal.isInteger() ? decimal.toNumber() : decimal.toFixed(2);

    return price
      ? ` (+${direction === "rtl" ? sum + normalizeCurrencyDisplaySymbol(currencySymbol) : normalizeCurrencyDisplaySymbol(currencySymbol) + sum})`
      : "";
  }

  private async createOptions() {
    const categoryId = this.layer.property.base_product?.category?.value;
    if (categoryId === undefined || categoryId === null) {
      return;
    }

    // 查询资源库
    const category = await loadResourceCategory(
      this.resourceCategories,
      categoryId,
      ResourceCategory.ADDITIONAL_PRODUCTS,
    );
    if (category?.list) {
      this.options = category.list;

      const type = Number(category.type);
      this.showType = getShowType(type, true);
      this.dropdownMode = type === 2;
      if (category.json) {
        this.showTooltip = category.json.switch !== "0";
        this.placeholder = category.json.placeholder;
        this.showThumbnails = category.json.showThumbnails;
        this.tooltipType = category.json.switch as TooltipType;
      }
    }
  }
}
