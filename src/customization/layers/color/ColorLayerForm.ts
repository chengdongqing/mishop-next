import { ColorOption } from "@pod/enums/layer";
import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { IFormItem, IFormItemType, ILayerForm } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { getShowType, loadResourceCategory } from "@pod/utils/resource";

export class ColorLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];

  constructor(
    private layer: IArtworkLayer,
    private resourceCategories: IResourceCategory[],
    private langData: ILanguagePack | undefined,
  ) {
    this.keyPrefix = layer.id + "_";
    this.property = layer.property;

    const bc = layer.property.base_color;

    // 表单标题
    this.label = bc?.title || layer.title;

    // 是否必填
    this.isRequired = !!bc?.requiredOn;
  }

  private addSwitch() {
    const bc = this.property.base_color;
    if (!bc?.layerToggleOn) {
      return;
    }

    const defaultChecked = bc?.layerDefaultEnable;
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

    const bc = this.property.base_color;
    if (bc?.option === 0) {
      return;
    }

    await this.addColorFormItem();
  }

  private async addColorFormItem() {
    const form = new ColorForm(this.layer, this.resourceCategories);
    const formItem = await form.create(this.keyPrefix);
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

class ColorForm {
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
    const bc = this.layer.property.base_color;
    if (bc?.colorOption !== 1 || !bc.colorSelectCategory) {
      return;
    }
    const categoryId = this.layer.property.base_color?.colorSelectCategory?.value;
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

    this.applyDefaultValue();
  }

  private applyDefaultValue() {
    const { tools, property } = this.layer;

    // 保存原始值
    tools.__fill = tools.material?.color ?? tools.fill;

    const defaultValue = property.base_color?.colorSelectCategory?.selectID;
    if (defaultValue) {
      const res = this.options.find((item) => item.id === defaultValue);
      if (res) {
        tools.fill = res.color;
        if (
          tools.material &&
          property.fixedMaterial?.enabled &&
          typeof res.color === "string" &&
          /^#[0-9a-f]{6}$/i.test(res.color)
        )
          tools.material.color = res.color;
      }
    }
  }

  async create(keyPrefix: string): Promise<IFormItem | null> {
    await this.createOptions();

    const bc = this.layer.property.base_color;
    const options = this.options;

    const key = keyPrefix + 3;
    const { tools, property } = this.layer;
    const tint = (value: string | undefined) => {
      if (
        tools.material &&
        property.fixedMaterial?.enabled &&
        typeof value === "string" &&
        /^#[0-9a-f]{6}$/i.test(value)
      )
        tools.material.color = value;
    };

    if (bc?.colorOption === ColorOption.COLOR_CATEGORY) {
      return {
        key: key + "_color",
        type: this.showType,
        value: bc.colorSelectCategory?.selectID,
        placeholder: this.placeholder,
        select: {
          options,
          showTooltip: this.showTooltip,
          showThumbnails: this.showThumbnails,
          dropdownMode: this.dropdownMode,
        },
        updateLayer(res: IResource) {
          if (res) {
            tools.fill = res.color;
            tint(res.color);
          } else {
            tools.fill = tools.__fill;
            tint(tools.__fill);
          }
        },
      };
    }

    return {
      key: key + "_color",
      type: "color",
      value: tools.material?.color ?? tools.fill,
      defaultValue: tools.material?.color ?? tools.fill,
      updateLayer(value: string) {
        tools.fill = value;
        tint(value);
      },
    };
  }
}
