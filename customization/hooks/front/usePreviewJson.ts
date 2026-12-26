import { normalizeNativeTextColor } from "@pod/contracts/api/native-text-choices";
import { ColorOption, ImageLayerOption, LayerType } from "@pod/enums/layer";
import { uploadStorefrontFile } from "@pod/services/common";
import { IArtwork, IArtworkLayer, IArtworkSong, IArtworkTemplate } from "@pod/types/artwork";
import { ICampaign, ICampaignProductImage } from "@pod/types/campaign";
import { IFormGroup } from "@pod/types/preview";
import { IResource } from "@pod/types/resource";
import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
import { createCampaignImage } from "@pod/utils/campaign/createCampaignImage";
import { extractNumber } from "@pod/utils/common";
import { blobToFile, canvasToBlob } from "@pod/utils/file";
import { songMetadataSnapshot } from "@pod/utils/music-metadata";
import { FormInstance } from "antd";
import dayjs from "dayjs";
import Decimal from "decimal.js";
import { useEffect } from "react";

export interface CustomizationInformation {
  // 定制信息详情
  customizationDetails: CustomizationDetail[];
  // 定制费用明细
  customizationFees: CustomizationFee[];
  // 附加商品详情
  additionalProducts?: AdditionalProduct[];
  // 商品图片地址
  productImageUrl: string;
  // 最终效果图
  previewUrl?: string;
}

interface CustomizationDetail {
  previewUrl: string;
  artworkId: number;
  artworkName: string;
  templateId: number;
  templateName: string;
  cartNote: Record<string, unknown>[];
}

interface AdditionalProduct {
  productId: number;
  skuId: number;
  price: number;
}

interface UsePreviewJsonProps {
  previewOnly?: boolean;
  campaign: ICampaign | null;
  form: FormInstance;
  images: ICampaignProductImage[];
  skuId: number | null;
  productImage: ICampaignProductImage | null;
  artworks: IArtwork[];
  filteredArtworks: IArtwork[];
  layersRef: Record<number, IArtworkLayer[]>;
  formGroupsRef: Record<number, IFormGroup[]>;
  filteredGroupsRef: Record<number, IFormGroup[]>;
  templatesRef: Record<number, IArtworkTemplate>;
}

export function usePreviewJson(props: UsePreviewJsonProps) {
  const {
    campaign,
    form,
    images,
    skuId,
    artworks,
    filteredArtworks,
    layersRef,
    formGroupsRef,
    filteredGroupsRef,
    templatesRef,
  } = props;

  async function createPreviewJson(): Promise<CustomizationInformation | null> {
    if (props.previewOnly) return null;
    const productImage = skuId
      ? images.find((item) => {
          return item.sku_ids?.split(",").map(Number).includes(skuId);
        }) || props.productImage
      : props.productImage;
    if (!productImage || !artworks.length) {
      return null;
    }

    /**
     * 获取表单信息要在上传之前执行，避免上传慢导致获取到的数据因为用户切换sku、修改表单等操作后变得不一致
     */
    const customizationDetails: CustomizationDetail[] = filteredArtworks.map((artwork) => {
      const template = templatesRef[artwork.id];
      const filteredGroups = filteredGroupsRef[artwork.id];
      const cartNote = createCustomizationForm(filteredGroups, artwork);

      return {
        cartNote,
        artworkId: artwork.id,
        artworkName: artwork.name,
        templateId: template.tid,
        templateName: template.name,
        // 图片上传后再补上
        previewUrl: "",
      };
    });

    /**
     * 生成定制费用
     */
    const customizationFees = filteredArtworks
      .map((artwork) => {
        const currentTemplate = templatesRef[artwork.id];
        const layers = layersRef[artwork.id];
        const filteredGroups = filteredGroupsRef[artwork.id];
        return createCustomizationFees(currentTemplate, layers, filteredGroups, artwork.id);
      })
      .reduce((acc, curr) => {
        return acc.concat(curr);
      }, []);

    /**
     * 生成附加商品数据
     */
    const additionalProducts: AdditionalProduct[] = filteredArtworks
      .map((artwork) => {
        const filteredGroups = filteredGroupsRef[artwork.id];
        return createAdditionalProductFees(filteredGroups);
      })
      .reduce((acc, curr) => {
        return acc.concat(curr);
      }, []);

    /**
     * 生成图片
     */
    if (productImage.layers?.some((layer) => layer.type === "print")) {
      const blobs = await createCampaignImage({
        artworks: filteredArtworks,
        productImage,
        layers: layersRef,
        formGroups: formGroupsRef,
        quality: campaign?.preview_image_quality,
      });

      // 保存上传逻辑，供并行上传
      const uploadPromises: Promise<string | void>[] = [];
      // 上传最终效果预览图
      const uploadPromise = (async () => {
        return (await uploadStorefrontFile(blobToFile(blobs.campaign, Date.now() + ".webp"))).data
          ?.fullurl;
      })();
      uploadPromises.push(uploadPromise);

      // 生成所有画布图
      const artworkImages: Record<number, string> = {};
      for (const id in blobs.artworks) {
        const artwork = filteredArtworks.find((item) => item.id === Number(id))!;

        const uploadPromise = (async () => {
          const canvas = await createArtworkCanvas({
            artwork,
            layers: layersRef[artwork.id],
            formGroups: formGroupsRef[artwork.id],
            isApplyRenderToCanvas: true,
          });
          const blob = await canvasToBlob(canvas, undefined, campaign?.preview_image_quality);
          const uploaded = (await uploadStorefrontFile(blobToFile(blob, Date.now() + ".webp"))).data
            ?.fullurl;
          if (!uploaded) throw new Error("Artwork upload failed");
          artworkImages[id] = uploaded;
        })();
        uploadPromises.push(uploadPromise);
      }
      // 并行上传，第一个是预览图
      const [previewUrl] = await Promise.all(uploadPromises);

      return {
        customizationDetails: customizationDetails.map((item) => ({
          ...item,
          previewUrl: artworkImages[item.artworkId],
        })),
        customizationFees,
        additionalProducts,
        productImageUrl: productImage.image_url,
        previewUrl: previewUrl!,
      };
    }

    return {
      customizationDetails,
      customizationFees,
      additionalProducts,
      productImageUrl: productImage.image_url,
    };
  }

  useEffect(() => {
    window.requestPodPreviewJson = async function ({ validateOnly = false, onSuccess, onFail }) {
      try {
        // 校验表单
        await form.validateFields();

        // 触发成功回调
        if (validateOnly) {
          onSuccess?.();
        } else {
          // 生成json
          const json = await createPreviewJson();
          if (json) {
            onSuccess?.(json);
          } else {
            onFail?.();
          }
        }
      } catch {
        // 表单校验失败触发submit以滚动到错误的字段
        form.submit();

        // 触发失败回调
        onFail?.();
      }
    };

    return () => {
      delete window.requestPodPreviewJson;
    };
  }, Object.values(props));

  return createPreviewJson;
}

interface CustomizationFee {
  id?: number;
  price: number;
  type: "option" | "template" | "neon" | "text";
  artworkId?: number;
  templateId?: number;
  layerId?: number;
  title?: string;
  neonPriceDetails?: {
    charPrice: number;
    colorPrice: number;
  };
  textPriceDetails?: {
    charPrice: number;
  };
}

export function createCustomizationFees(
  template: IArtworkTemplate,
  layers: IArtworkLayer[],
  groups: IFormGroup[],
  artworkId?: number,
) {
  const prices: CustomizationFee[] = [];

  // 模板的价格
  if (template?.custom_price && Number(template.custom_price) > 0) {
    prices.push({
      id: template.tid,
      type: "template",
      price: Number(template.custom_price),
      artworkId,
      templateId: template.id,
      title: template.name,
    });
  }

  // 查询所有是附加选项且有价格的图层
  const additionalLayers = layers
    .filter((layer) => {
      return (
        layer.type === "option" &&
        layer.property.base_option?.priceOn &&
        layer.property.base_option.price?.value.length
      );
    })
    // 根据表单顺序排序
    .sort((a, b) => a.index_preview - b.index_preview);
  // 附加选项的价格清单
  const additionalPrices = additionalLayers
    .map((layer) => {
      const targetGroup = groups.find((item) => {
        return item.layerId === layer.id;
      });
      const targetItem = targetGroup?.children[0];
      if (targetItem && targetItem.value !== undefined) {
        const price = layer.property.base_option?.price?.value.find((item) => {
          return item.id === targetItem.value;
        });

        if (price?.price) {
          return {
            id: price.id,
            type: "option",
            layerId: layer.layer_id,
            price: Number(price.price),
            title: targetGroup?.label,
            artworkId,
            templateId: template.id,
          } as CustomizationFee;
        }
      }
      return null;
    })
    .filter((item) => item) as CustomizationFee[];
  prices.push(...additionalPrices);

  // 计算霓虹灯费用
  const neonLayers = layers
    .filter((layer) => layer.type === LayerType.NEON && layer.property.neon?.priceOn)
    // 根据表单顺序排序
    .sort((a, b) => a.index_preview - b.index_preview);

  const neonPrices = neonLayers
    .map((layer) => {
      const neon = layer.property.neon!;

      // 既没有开启字符收费也没有颜色收费则不处理
      if (!neon.characterPriceOn && !neon.colorPriceOn) {
        return null;
      }

      let charPrice = 0,
        colorPrice = 0;

      // 计算字符价格
      const targetGroup = groups.find((item) => {
        return item.layerId === layer.id && item.key.endsWith("1");
      });
      if (
        !targetGroup ||
        targetGroup.children.some((item) => item.type === "switch" && item.value === false)
      )
        return null;
      const text = targetGroup.children.find((item) => item.type !== "switch")?.value as
        | string
        | undefined;
      if (neon.characterPriceOn && text) {
        // 计算总字符数量
        const charCount = text
          .toString()
          .split("")
          .filter((item) => item.trim()).length;
        // 字符数量小于等于免费的数量则不计算
        if (charCount > (neon.characterFreeLimit ?? 0)) {
          // 计算收费的字符数量
          const payableCharCount = charCount - (neon.characterFreeLimit ?? 0);
          // 计算费用
          charPrice = new Decimal(neon.characterPrice ?? 0).mul(payableCharCount).toNumber();
        }
      }

      // 获取选中的颜色价格
      if (neon.colorPriceOn && neon.colorPriceMap) {
        let category = neon.colorCategory;
        if (neon.inputColorChangeOn) {
          const targetGroup = groups.find((item) => {
            return item.layerId === layer.id && item.key.endsWith("3");
          });
          category = targetGroup?.children[0]?.value as number | undefined;
        }
        if (category && neon.colorPriceMap[category]) {
          colorPrice = neon.colorPriceMap[category];
        }
      }

      // 总价格
      const totalPrice = new Decimal(charPrice).plus(colorPrice).toNumber();

      return {
        id: neon.colorCategory,
        type: LayerType.NEON,
        layerId: layer.layer_id,
        price: totalPrice,
        title: targetGroup?.label,
        artworkId,
        templateId: template.id,
        neonPriceDetails: {
          charPrice,
          colorPrice,
        },
      } as CustomizationFee;
    })
    .filter((item) => item) as CustomizationFee[];
  prices.push(...neonPrices);

  // 计算文本费用
  const textLayers = layers
    .filter(
      (layer) =>
        layer.type === LayerType.TEXT &&
        layer.property.individuation_text?.priceOn &&
        layer.property.individuation_text.characterPrice,
    )
    // 根据表单顺序排序
    .sort((a, b) => a.index_preview - b.index_preview);

  const textPrices = textLayers
    .map((layer) => {
      const ivt = layer.property.individuation_text!;

      let charPrice = 0;

      // 计算字符价格
      const targetGroup = groups.find((item) => {
        return item.layerId === layer.id && item.key.endsWith("1");
      });
      if (
        !targetGroup ||
        targetGroup.children.some((item) => item.type === "switch" && item.value === false)
      )
        return null;
      const text = targetGroup.children.find((item) => item.type !== "switch")?.value as
        | string
        | undefined;
      if (text) {
        // 计算总字符数量
        const charCount = text
          .toString()
          .split("")
          .filter((item) => item.trim()).length;
        // 字符数量小于等于免费的数量则不计算
        if (charCount > (ivt.characterFreeLimit ?? 0)) {
          // 计算收费的字符数量
          const payableCharCount = charCount - (ivt.characterFreeLimit ?? 0);
          // 计算费用
          charPrice = new Decimal(ivt.characterPrice ?? 0).mul(payableCharCount).toNumber();
        }
      }

      return {
        type: LayerType.TEXT,
        layerId: layer.layer_id,
        price: charPrice,
        title: targetGroup?.label,
        artworkId,
        templateId: template.id,
        neonPriceDetails: {
          charPrice,
        },
      } as CustomizationFee;
    })
    .filter((item) => item) as CustomizationFee[];
  prices.push(...textPrices);

  return prices;
}

export function createAdditionalProductFees(groups: IFormGroup[]) {
  const values: AdditionalProduct[] = [];

  for (const group of groups) {
    if (group.layer.type === LayerType.PRODUCT) {
      for (const formItem of group.children) {
        if (formItem.value) {
          const option = formItem.select?.options.find((o) => o.id === formItem.value) as IResource;
          if (option.product_id && option.sku_id && option.sku_price) {
            const price = extractNumber(option.sku_price) ?? 0;

            values.push({
              productId: option.product_id,
              skuId: option.sku_id,
              price,
            });
          }
        }
      }
    }
  }

  return values;
}

export function createCustomizationForm(groups: IFormGroup[], artwork: IArtwork) {
  return groups
    .filter((group) => {
      // 过滤有开关且关闭的
      const switchItem = group.children.find((item) => {
        return item.type === "switch";
      });
      if (switchItem && switchItem.value === false) {
        return false;
      }

      // 过滤没有开启个性化的
      const { layer } = group;
      if (
        (layer.type === LayerType.IMAGE &&
          layer.property.individuation_image?.option === ImageLayerOption.NO) ||
        (layer.type === LayerType.TEXT && layer.property.individuation_text?.option === 0) ||
        (layer.type === LayerType.PARAGRAPH &&
          layer.property.individuation_paragraph?.option === 0) ||
        (layer.type === LayerType.COLOR && layer.property.base_color?.option === 0) ||
        (layer.type === LayerType.CALENDAR && layer.property.calendar?.personalization === 0)
      ) {
        return false;
      }

      return (
        ![LayerType.PARAGRAPH, LayerType.TEXT, LayerType.CALENDAR, LayerType.NEON].includes(
          group.layer.type,
        ) ||
        group.key.endsWith("1") ||
        group.key.endsWith("date")
      );
    })
    .map((group) => {
      const layer = group.layer;

      return {
        layer_id: layer.layer_id,
        layer_title: layer.title,
        layer_type: layer.type,
        title: group?.label || layer.title,
        write: writeLayer(artwork, layer, groups, group),
      };
    });
}

function writeLayer(
  artwork: IArtwork,
  layer: IArtworkLayer,
  groups: IFormGroup[],
  group?: IFormGroup,
) {
  const { tools, property } = layer;

  // 获取选项
  const findOption = (options: IResource[] | undefined, id: unknown) =>
    options?.find((item) => item.id === id);

  // 获取剪贴画默认值
  const getDefaultClipart = () => {
    const defaultGroup = property.clipartGroup?.group?.valueDefaultGroup;
    const defaultId = property.clipartGroup?.group?.valueDefault;

    return artwork.clipart_categories
      .find((cat) => cat.id === defaultGroup)
      ?.list?.find((item) => item.id === defaultId);
  };

  switch (layer.type) {
    case LayerType.IMAGE:
      switch (property.individuation_image?.option) {
        case ImageLayerOption.UPLOAD_PHOTO:
          return {
            width: tools.width,
            height: tools.height,
            valueImageUrl: layer.__uploaded_url,
            uploadId: layer.__nativeUploadId,
            original_img_url: property.imageUpload?.imageEffectSet?.original_img_url,
          };
        case ImageLayerOption.MAP:
          const map = property.map!;
          const place = map.__place;

          if (group?.key.endsWith("map_styles")) {
            return {
              style: map.__styleName,
            };
          }

          return {
            longitude: place?.center?.lng,
            latitude: place?.center?.lat,
            zoom: place?.zoom,
            title: place?.title,
            place: place?.place,
            snapshot: map.snapshot,
          };
        case ImageLayerOption.IMAGE_TEXT:
          const it = property.imageText!;

          return {
            text: it.__value,
          };
      }

      if (layer.__image_updated === false) {
        return {};
      }

      const clipartFormItem = group?.children.find((item) => item.key.endsWith("clipart"));
      if (!clipartFormItem?.value) {
        const parentGroupItem = group?.children.find((item) => item.key.endsWith("group"));
        const cachedOption = findOption(
          parentGroupItem?.childrenOptions as IResource[],
          parentGroupItem?.childrenValue,
        );
        if (cachedOption) {
          return {
            id: cachedOption.id,
            width: cachedOption.width,
            height: cachedOption.height,
            valueImageName: cachedOption.name,
            valueImageUrl: cachedOption.image_url,
          };
        }

        const defaultOption = getDefaultClipart();
        return defaultOption
          ? {
              id: defaultOption.id,
              width: defaultOption.width,
              height: defaultOption.height,
              valueImageName: defaultOption.name,
              valueImageUrl: defaultOption.image_url,
            }
          : {};
      }

      const selectedOption = findOption(
        clipartFormItem?.select?.options as IResource[],
        clipartFormItem.value,
      );
      return selectedOption
        ? {
            id: selectedOption.id,
            width: selectedOption.width,
            height: selectedOption.height,
            valueImageName: selectedOption.name,
            valueImageUrl: selectedOption.image_url,
          }
        : {};

    case "option":
      const optionFormItem = group?.children[0];
      if (!optionFormItem?.value) return {};

      const selectedOption1 = findOption(
        optionFormItem?.select?.options as IResource[],
        optionFormItem.value,
      );
      const name = selectedOption1?.name?.split(" +")[0];

      return { id: selectedOption1?.id, name };
    case LayerType.PRODUCT:
      const productFormItem = group?.children[0];
      if (!productFormItem?.value) return {};

      const selectedProduct1 = findOption(
        productFormItem?.select?.options as IResource[],
        productFormItem.value,
      );
      const productName = selectedProduct1?.name;

      return { id: selectedProduct1?.id, name: productName };

    case LayerType.TEXT:
    case LayerType.PARAGRAPH:
      const textProperties: Partial<{
        colorTitle: string;
        fill: string;
        fontTitle: string;
        fontFamily: string;
        fontUrl: string;
        fulltext: string;
        text: string;
      }> = {};

      // 获取文本值
      const formItem = group?.children[group.children.length - 1];
      const rawTextValue = formItem?.value;
      let textValue =
        typeof rawTextValue === "string"
          ? rawTextValue
          : typeof rawTextValue === "number" && Number.isFinite(rawTextValue)
            ? String(rawTextValue)
            : undefined;
      if (
        textValue === undefined &&
        formItem &&
        ["input", "textarea", "numberInput", "date"].includes(formItem.type)
      )
        textValue = "";
      if (formItem && textValue !== undefined) {
        // 处理日期格式
        if (formItem.type === "date" && formItem.input?.dateFormat) {
          const date = dayjs(textValue);
          if (date.isValid()) {
            textValue = date.format(formItem.input?.dateFormat);
          }
        }

        textProperties.fulltext = textValue;
        textProperties.text = textValue;
      }

      // 获取颜色
      const colorGroup = groups.find((g) => g.layerId === layer.id && g.key.endsWith("3"));
      const colorFormItem = colorGroup?.children[0];
      const colorName = findOption(
        colorFormItem?.select?.options as IResource[],
        colorFormItem?.value,
      )?.name;
      if (
        layer.property.individuation_text?.inputColorChangeOn ||
        layer.property.individuation_paragraph?.inputColorChangeOn
      ) {
        if (
          (layer.type === "text" &&
            (layer.property.individuation_text?.colorOption === ColorOption.COLOR_CATEGORY ||
              layer.property.individuation_text?.colorOption ===
                ColorOption.MULTICOLOR_CATEGORY)) ||
          (layer.type === "paragraph" &&
            layer.property.individuation_paragraph?.colorOption === ColorOption.COLOR_CATEGORY)
        ) {
          if (colorName) {
            textProperties.fill = colorName;
          }
        } else {
          textProperties.fill = tools.fill === "#000" ? "#000000" : tools.fill;
        }
      }

      // 获取字体
      const fontGroup = groups.find((g) => g.layerId === layer.id && g.key.endsWith("2"));
      const fontFormItem = fontGroup?.children[0];
      if (fontFormItem?.value) {
        textProperties.fontFamily = tools.fontFamily;
        textProperties.fontUrl = tools.fontUrl;
      }

      // 设置标题
      if (layer.type === "text") {
        if (property.individuation_text?.inputFontChangeOn) {
          textProperties.fontTitle = fontGroup?.label;
        }
        if (property.individuation_text?.inputColorChangeOn) {
          textProperties.colorTitle = colorGroup?.label;
        }
      } else {
        if (property.individuation_paragraph?.inputFontChangeOn) {
          textProperties.fontTitle = fontGroup?.label;
        }
        if (property.individuation_paragraph?.inputColorChangeOn) {
          textProperties.colorTitle = colorGroup?.label;
        }
      }

      const textConfig =
        layer.type === "text" ? property.individuation_text : property.individuation_paragraph;
      const nativeFontChoice =
        textConfig?.inputFontChangeOn && fontFormItem
          ? { fontId: typeof fontFormItem.value === "number" ? fontFormItem.value : null }
          : {};
      const nativeColorChoice =
        textConfig?.inputColorChangeOn && colorFormItem
          ? textConfig.colorOption === ColorOption.COLOR_CATEGORY
            ? { colorId: typeof colorFormItem.value === "number" ? colorFormItem.value : null }
            : textConfig.colorOption === ColorOption.COLOR_PICKER
              ? { color: normalizeNativeTextColor(colorFormItem.value ?? tools.fill) }
              : {}
          : {};
      return {
        valueTextProperty: textProperties,
        ...nativeFontChoice,
        ...nativeColorChoice,
        ...(formItem?.type === "date" && typeof formItem.value === "string"
          ? { conditionValue: formItem.value }
          : {}),
      };

    case LayerType.COLOR:
      const colorForm =
        group?.children[0].type === "switch" ? group?.children[1] : group?.children[0];
      const selectedColor = findOption(colorForm?.select?.options as IResource[], colorForm?.value);

      const baseColor = group?.layer.property.base_color?.colorOption;

      if (baseColor === 1) {
        if (selectedColor?.name) {
          return { id: selectedColor.id, name: selectedColor.name };
        }
      } else if (baseColor === 2) {
        return { color: colorForm?.value || tools.fill };
      }
      return {};

    case LayerType.MUSIC:
      const musicValue = (
        group?.children[0].type === "switch" ? group?.children[1] : group?.children[0]
      )?.value as IArtworkSong;
      if (!musicValue) {
        return {};
      }

      return {
        ...songMetadataSnapshot(musicValue),
        selection_token: musicValue.selection_token,
      };

    case LayerType.CALENDAR:
      const calendarProperties = layer.property.calendar;
      const internalCalendarProps = calendarProperties as typeof calendarProperties & {
        __selectedDate?: string | null;
      };

      let effectiveDate: string | undefined;

      if (
        internalCalendarProps?.selectedDate &&
        internalCalendarProps.selectedDate === internalCalendarProps.__selectedDate
      ) {
        effectiveDate = undefined;
      } else {
        effectiveDate = internalCalendarProps?.selectedDate
          ? internalCalendarProps.selectedDate
          : undefined;
      }

      const calendar: Partial<{
        date?: string | undefined;
        fill?: string;
        fontFamily?: string;
        fontUrl?: string;
        fontTitle?: string;
        colorTitle?: string;
      }> = {};
      if (layer.property?.calendar?.personalization) {
        if (effectiveDate) {
          calendar.date = effectiveDate;
        }

        const fontGroup1 = groups.find((g) => g.layerId === layer.id && g.key.endsWith("2"));
        if (property.calendar?.inputFontChangeOn && fontGroup1) {
          calendar.fontTitle = fontGroup1.label;
          const fontFormItem1 = fontGroup1.children[0];
          if (fontFormItem1?.value) {
            calendar.fontFamily = tools.fontFamily;
            calendar.fontUrl = tools.fontUrl;
          }
        }

        const colorGroup1 = groups.find((g) => g.layerId === layer.id && g.key.endsWith("3"));
        if (property.calendar?.inputColorChangeOn && colorGroup1) {
          calendar.colorTitle = colorGroup1.label;
          const colorFormItem1 = colorGroup1.children[0];
          const colorName1 = findOption(
            colorFormItem1?.select?.options as IResource[],
            colorFormItem1?.value,
          )?.name;

          if (property.calendar.colorOption === 1) {
            if (colorName1) {
              calendar.fill = colorName1;
            }
          } else {
            calendar.fill = tools.fill === "#000" ? "#000000" : tools.fill;
          }
        }
      }

      return calendar;

    case LayerType.NEON:
      const neon = property.neon!;
      const neonValues: Partial<{
        text: string;
        color: string;
        fontFamily: string;
        fontUrl: string;
        colorTitle: string;
        fontTitle: string;
      }> = {};

      // 获取输入的文本
      const text = group?.children[0].value as string | undefined;
      if (text) {
        neonValues.text = text;
      }

      // 获取选择的字体
      if (neon.inputFontChangeOn) {
        const fontGroup = groups.find((g) => g.layerId === layer.id && g.key.endsWith("2"));
        neonValues.fontTitle = fontGroup?.label;
        const fontFormItem = fontGroup?.children[0];
        if (fontFormItem?.value) {
          neonValues.fontFamily = tools.fontFamily;
          neonValues.fontUrl = tools.fontUrl;
        }
      }

      // 获取选择的颜色
      if (neon.inputColorChangeOn) {
        const colorGroup = groups.find((g) => g.layerId === layer.id && g.key.endsWith("3"));
        neonValues.colorTitle = colorGroup?.label;
        const colorFormItem = colorGroup?.children[0];
        const option = findOption(
          colorFormItem?.select?.options as IResource[],
          colorFormItem?.value,
        );
        const colorName = option?.origin_name ?? option?.name;
        if (colorName) {
          neonValues.color = colorName;
        }
      }

      return neonValues;
    default:
      return {};
  }
}
