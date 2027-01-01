import { useAdminT } from "@/i18n/admin/client";
import { notification } from "@pod/utils/notification";
import { LazyContainer } from "@pod/components/LazyContainer/LazyContainer";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { handleImageEffect } from "@pod/services/artwork";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { BoundingRect, Size } from "@pod/types/common";
import libraryUpload from "@pod/features/(admin)/artwork-editor/layers/image-layer/library-upload.ts";
import {
  AcceptedImageFormats,
  blobToBase64,
  blobToFile,
  compressImage,
  file2Png,
  loadImage,
  replaceFileExtension,
  toPngIfHeic,
} from "@pod/utils/file";
import { CloseCircleFilled, UploadOutlined } from "@ant-design/icons";
import { useMemoizedFn, useToggle, useUpdate } from "ahooks";
import { Button, Space, Spin, Tooltip, Upload } from "antd";
import { NativeBuyerUploadContext } from "@pod/features/native-product-preview/NativeBuyerUploadContext";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import HostImageUpload from "./HostImageUpload";
import { memo, useContext, useMemo, useState } from "react";
import { CropModal, PhotoIcon, RepositionModal } from "./components";
import { filterDependentLayers } from "./components/RepositionModal/filterDependentLayers";
import { handleSharedUploadReposition } from "./components/RepositionModal/handleSharedUploadReposition";
import { useSetupDimensions } from "./components/RepositionModal/useSetupDimensions";
import { imageUploadStyles as styles } from "./image-upload-classes";

interface ImageUploadProps {
  layer: IArtworkLayer;
  cropEnabled: boolean;
  repositionEnabled: boolean;
  onChange: (url?: string) => void;
  onFileChange: (type?: string) => void;
}

function ArtworkPreviewImageUpload({
  layer,
  cropEnabled,
  repositionEnabled,
  onChange,
  onFileChange,
}: ImageUploadProps) {
  const t = useAdminT();
  const { tools, property } = layer;
  const { layers, langData, direction, productId } = useFormContext();

  const update = useUpdate();
  const [uploading, setUploading] = useState(false);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [cropperModalOpen, { toggle: toggleCropperModal }] = useToggle();
  const [repositionOpen, { toggle: toggleRepositionOpen }] = useToggle();

  // 自定义形状图片
  const customShape = property.imageUpload?.customShape;
  const shapeImage = customShape?.enabled
    ? customShape.type === 1
      ? customShape.libraryShapeUrl
      : customShape.uploadShapeUrl
    : undefined;

  // 上传组件样式
  const uploadStyle = property.imageUpload?.uploadStyle;
  const backgroundImage = uploadStyle?.enabled
    ? uploadStyle.type === 1
      ? uploadStyle.libraryImageUrl
      : uploadStyle.uploadImageUrl
    : undefined;

  // 图像效果
  const imageEffects = property.imageUpload?.imageEffectSet?.imageEffects;

  const handleImageUpload = useMemoizedFn((file: File) => {
    setUploading(true);
    window.onPodUploadChange?.("uploadStart");
    window.imageUploading = true;

    return handleUpload(file, imageEffects?.length ? imageEffects : undefined);
  });

  /**
   * 提取图片上传接口
   */
  const handleUpload = async (file: File, effects?: string[]) => {
    async function buildEffectParams() {
      let finalFile = file;

      // webp/gif等图像处理服务不支持的图片格式转png
      if (["webp", "gif"].some((f) => file.type.indexOf(f) !== -1)) {
        const blob = await file2Png(file);
        finalFile = blobToFile(blob, replaceFileExtension(file.name, ".png"));
      }

      const effectParams = {
        file: finalFile,
        action: effects,
        source: "1",
        product_id: "",
      };
      if (window.phpData?.product_id) {
        effectParams.product_id = String(window.phpData.product_id);
        effectParams.source = "3";
      } else if (productId) {
        effectParams.product_id = productId.toString();
        effectParams.source = "2";
      }
      return effectParams;
    }

    try {
      // An editor's unsaved personalization preview is local/transient. No
      // buyer ID or public storage is created; explicit image-effect requests
      // keep the real catalog-editor authorization boundary.
      const res = effects
        ? await handleImageEffect(await buildEffectParams())
        : {
            data: {
              fullurl: await blobToBase64(file),
              img_url: undefined,
              original_img_url: undefined,
            },
          };

      const url = effects ? res.data?.img_url : res.data?.fullurl;
      if (effects) {
        property.imageUpload!.imageEffectSet!.original_img_url = res.data
          ?.original_img_url as string;
      }
      if (url) {
        if (!layer.__url) {
          layer.__url = layer.url;
        }
        // 重新定位
        if (repositionEnabled) {
          // 重新上传后要清除之前可能存在的坐标数据
          tools.__width = undefined;
          tools.__height = undefined;
          tools.__left = undefined;
          tools.__top = undefined;
          tools.__angle = undefined;

          dependentLayers.forEach((item) => handleSharedUploadReposition(item, layer));
        }
        onChange(url);
        if (repositionEnabled) toggleRepositionOpen();
      }
      layer.__upload_error = undefined;
    } catch (e: unknown) {
      layer.__upload_error = e instanceof Error ? e.message : String(e);
    } finally {
      setUploading(false);

      // 防止图片上传成功后还没合成就被加入购物车
      setTimeout(() => {
        window.onPodUploadChange?.("uploadEnd");
        window.imageUploading = false;
      }, 500);
    }
  };

  // 上传后初始化重新定位的位置
  useSetupDimensions(layer, repositionEnabled, (image) => {
    const dependentLayers = filterDependentLayers(layers, layer);
    if (dependentLayers.length) {
      dependentLayers.forEach((item) => handleSharedUploadReposition(item, layer, image));
      const url = layer.__uploaded_url;
      // Notify the reactive preview only while the same image is selected.
      setTimeout(() => {
        if (layer.__uploaded_url === url) layer.url = layer.url!;
      }, 1000);
    }
  });

  /**
   * 判断是否有图片处理效果
   */
  const hasImageEffects = async (file: File) => {
    if (imageEffects?.length) {
      const imageEffectList = property.imageUpload?.imageEffectSet?.imageEffectList;
      const size = file.size / 1024 / 1024;
      const isAllAdvanced = imageEffectList?.every((item) => item.typeCode === "imgMakePro");
      const inAllNormal = imageEffectList?.every((item) => item.typeCode === "imgMake");
      const includeNormal = imageEffectList?.some((item) => item.typeCode === "imgMake");
      const includeAdvanced = imageEffectList?.some((item) => item.typeCode === "imgMakePro");

      // 是否全部高级
      if (isAllAdvanced) {
        if (size > 15) {
          layer.__upload_error =
            langData?.translate.upload_image_advanced_tips ||
            "The image size cannot exceed 15M, and the width and height cannot exceed 4096x4096";
          update();
          return true;
        }
      }

      // 是否全部普通
      else if (inAllNormal) {
        if (size > 3) {
          layer.__upload_error =
            langData?.translate.upload_image_mixed_tips ||
            "The image size cannot exceed 3M, and the width and height cannot exceed 2000x2000";
          update();
          return true;
        }
      }

      // 只要有普通 （普通 + fotor）
      else if (includeNormal) {
        if (size > 3) {
          layer.__upload_error =
            langData?.translate.upload_image_mixed_tips ||
            "The image size cannot exceed 3M, and the width and height cannot exceed 2000x2000";
          update();
          return true;
        }
      }

      // 高级 + fotor
      else if (includeAdvanced) {
        if (size > 15) {
          layer.__upload_error =
            langData?.translate.upload_image_advanced_tips ||
            "The image size cannot exceed 15M, and the width and height cannot exceed 4096x4096";
          update();
          return true;
        }
      }
    }
    return false;
  };

  // 图片上传前的处理
  async function beforeUpload(file: File) {
    try {
      file = await toPngIfHeic(file);
      file = await compressImgSize(file);
    } catch (e) {
      notification?.error({
        message: "无法处理此图片",
        description: e instanceof Error ? e.message : "请尝试PNG或JPEG",
      });
      return false;
    }

    const imgUploadType = property.imageUpload?.type;

    // 直接上传时和重新定位才校验，裁剪时在裁剪后校验
    if (imgUploadType === 1 || imgUploadType === 3) {
      // 判断是否有图片处理效果
      if (await hasImageEffects(file)) return false;

      // 根据用户输入 判断最小尺寸
      if (!(await checkMinimumSizeIfEnable(property, file))) {
        const { minWidth, minHeight } = property.imageUpload?.minimumSize ?? {};
        layer.__upload_error = (
          langData?.translate.upload_size_error ||
          "Your photo does not meet the minimum resolution requirement. Please upload a photo larger than %s"
        ).replace("%s", `${minWidth || 0}x${minHeight || 0}`);
        update();
        return false;
      } else if (file.size / 1024 / 1024 > 10) {
        // 普通图片上传限制10M
        layer.__upload_error =
          langData?.translate.upload_image_normal_tips || "The file size cannot exceeds 10 MB";
        update();
        return false;
      } else if (layer.__upload_error) {
        layer.__upload_error = undefined;
      }
    }
    if ((file && imgUploadType === 2) || imgUploadType === 3) {
      // 图片校验
      onFileChange("file");
    }
    setOriginalFile(file);
    if (!cropEnabled) {
      await handleImageUpload(file);
    } else {
      toggleCropperModal();
    }
    return false;
  }

  // 所有依赖此图层的其他图层
  const dependentLayers = useMemo(() => {
    return filterDependentLayers(layers, layer);
  }, [layers, layer]);

  function updateReposition(rect: BoundingRect, imageSize: Size | null) {
    const newRect = {
      __width: rect.width,
      __height: rect.height,
      __left: rect.left,
      __top: rect.top,
      __angle: rect.angle,
    };
    Object.assign(tools, newRect);
    // 同步更新共享此图层的其他图层
    dependentLayers.forEach((item) => {
      handleSharedUploadReposition(item, layer, imageSize);
    });
    onChange(layer.__uploaded_url || layer.url!);
  }

  // 图片上传前进行文件大小及尺寸压缩
  async function compressImgSize(file: File) {
    const imageEffectList = property.imageUpload?.imageEffectSet?.imageEffectList;
    // 当前文件的尺寸
    const objectUrl = URL.createObjectURL(file);
    const { width, height } = await loadImage(objectUrl).finally(() =>
      URL.revokeObjectURL(objectUrl),
    );

    // 上传的尺寸
    let w = width;
    let h = height;

    // 最大尺寸
    const maxSize = Math.max(width, height);

    // 有普通图像处理
    const includeNormal = imageEffectList?.some((item) => item.typeCode === "imgMake");

    // 有高级图像处理
    const includeAdvanced = imageEffectList?.some((item) => item.typeCode === "imgMakePro");

    // 普通图像处理条件
    const isNormal = includeNormal && maxSize > 2000;
    // 高级图像处理条件
    const isAdvanced = !includeNormal && includeAdvanced && maxSize > 4096;

    // 更改尺寸
    if (isNormal) {
      if (width > height) {
        w = 2000;
        h = Math.round((w / width) * height);
      } else {
        h = 2000;
        w = Math.round((h / height) * width);
      }
    }
    if (isAdvanced) {
      if (width > height) {
        w = 4096;
        h = Math.round((w / width) * height);
      } else {
        h = 4096;
        w = Math.round((h / height) * width);
      }
    }

    // 是否压缩
    if (file.size > 1024 * 1024 * 2 || isNormal || isAdvanced) {
      file = await compressImage(file, w, h);
    }
    return file;
  }

  function handleRemove() {
    // 重置位置
    tools.__left = tools.__top = tools.__width = tools.__height = tools.__angle = undefined;
    dependentLayers.forEach((item) => handleSharedUploadReposition(item, layer));
    // 恢复原图。onChange 会同步 url 和上传标记，因此最后再清空标记。
    onChange(layer.__album_url || layer.__url);
    layer.__uploaded_url = undefined;
    // 删除图片后，同步更新上传校验
    onFileChange();
  }

  const isDefaultImage = backgroundImage === libraryUpload[0]?.thumb_image_url;
  // const isDefaultStyle = !(uploadStyle?.enabled && ((uploadStyle?.type === 1 && uploadStyle?.libraryImageUrl !== libraryUpload[0]?.thumb_image_url) || (uploadStyle?.type === 2 && Boolean(uploadStyle?.uploadImageUrl))))
  const isDefaultStyle = Boolean(uploadStyle?.enabled) === false;

  let imageContainer = null;
  if (layer.__uploaded_url) {
    imageContainer = <img src={layer.__uploaded_url} alt={""} />;
  } else if (backgroundImage && !isDefaultImage) {
    imageContainer = <img src={backgroundImage} alt={""} />;
  } else {
    imageContainer = (
      <span aria-hidden="true">
        <PhotoIcon style={{ fontSize: "60px" }} />
      </span>
    );
  }

  return (
    <div className="relative">
      {isDefaultStyle && (
        <div className={`${styles.image_wrapper}`} dir={direction}>
          {imageContainer}
          {layer.__uploaded_url && !uploading && (
            <button
              type="button"
              aria-label="移除已上传照片"
              className={styles.removeBtn}
              onClick={handleRemove}
            >
              <CloseCircleFilled aria-hidden="true" style={{ fontSize: "20px" }} />
            </button>
          )}
        </div>
      )}

      {!isDefaultStyle && (
        <div
          className={`${styles.image_wrapper_upload} ${layer.__uploaded_url ? styles.image_wrapper_upload_border : "border-[#0866ff]"}`}
          dir={direction}
        >
          <Upload
            showUploadList={false}
            accept={AcceptedImageFormats}
            beforeUpload={beforeUpload}
            disabled={uploading}
            style={{ display: "block", width: "100%", height: "100%" }}
          >
            <Tooltip
              title={t("catalog.detailImageHint")}
              trigger={["hover", "focus"]}
              mouseEnterDelay={0.1}
            >
              <button
                type="button"
                aria-label="选择照片"
                aria-description={t("catalog.detailImageHint")}
                disabled={uploading}
                className={styles.image_wrapper_background}
              >
                {imageContainer}
                <UploadOutlined
                  className={`${styles.upload_outlined} ${layer.__uploaded_url ? styles.upload_outlined_black : "bg-[#0866ff]"}`}
                />
              </button>
            </Tooltip>
          </Upload>
          {layer.__uploaded_url && !uploading && (
            <button
              type="button"
              aria-label="移除已上传照片"
              className={styles.removeBtn}
              onClick={handleRemove}
            >
              <CloseCircleFilled aria-hidden="true" style={{ fontSize: "20px" }} />
            </button>
          )}
        </div>
      )}

      {imageEffects && imageEffects.length > 0 && uploading && (
        <div
          className={styles.image_loading}
          style={{
            right: direction === "rtl" ? 0 : undefined,
            left: direction === "rtl" ? undefined : 0,
          }}
        >
          <Spin spinning size={"large"} />
          <div className={styles.upload_tip}>
            {langData?.translate.imageEffectDuration || "AI algorithms require some time"}
          </div>
        </div>
      )}

      {/* 非默认样式上传增加loading效果 */}
      {!isDefaultStyle && !(imageEffects && imageEffects.length > 0) && uploading && (
        <div
          className={styles.image_loading}
          style={{
            justifyContent: "center",
            right: direction === "rtl" ? 0 : undefined,
            left: direction === "rtl" ? undefined : 0,
          }}
        >
          <Spin spinning />
        </div>
      )}

      {layer.__upload_error && <div className={styles.photo_error}>{layer.__upload_error}</div>}
      <Space wrap style={{ display: "flex" }}>
        {isDefaultStyle && (
          <Upload
            showUploadList={false}
            accept={AcceptedImageFormats}
            beforeUpload={beforeUpload}
            disabled={uploading}
          >
            <Tooltip
              title={t("catalog.detailImageHint")}
              trigger={["hover", "focus"]}
              mouseEnterDelay={0.1}
            >
              <Button
                type={"primary"}
                size={"middle"}
                loading={uploading}
                icon={<UploadOutlined />}
                aria-description={t("catalog.detailImageHint")}
              >
                {!layer.__uploaded_url
                  ? langData?.translate.choose_an_image || "Choose an image"
                  : langData?.translate.choose_another_image || "Choose another image"}
              </Button>
            </Tooltip>
          </Upload>
        )}
        {/* 重新裁剪 */}
        {cropEnabled && layer.__uploaded_url && originalFile && (
          <Button
            size={"middle"}
            disabled={uploading}
            onClick={() => {
              toggleCropperModal();
            }}
          >
            {langData?.translate.re_customize || "Re-customize"}
          </Button>
        )}
        {/* 重新定位 */}
        {repositionEnabled && layer.__uploaded_url && (
          <Button
            size={"middle"}
            disabled={uploading}
            onClick={() => {
              toggleRepositionOpen();
            }}
          >
            {langData?.translate.re_customize || "Re-customize"}
          </Button>
        )}
      </Space>
      {property.imageUpload?.uploadRemark && (
        <div className={styles.remark}>{property.imageUpload.uploadRemark}</div>
      )}

      {/* 图片裁剪弹窗 */}
      <LazyContainer open={cropperModalOpen}>
        <CropModal
          file={originalFile}
          shapeImage={shapeImage}
          aspectRatio={tools.width / tools.height}
          minimumSize={property.imageUpload?.minimumSize}
          onCancel={toggleCropperModal}
          onChange={async (file) => {
            toggleCropperModal();
            await handleImageUpload(file);
          }}
          hasImageEffects={hasImageEffects}
          upload_error={layer.__upload_error}
        />
      </LazyContainer>
      {/* 重新定位弹窗 */}
      <LazyContainer open={repositionOpen} destroyOnHidden>
        <RepositionModal
          layerId={layer.id}
          onCancel={toggleRepositionOpen}
          onChange={(rect, imageSize) => {
            toggleRepositionOpen();
            updateReposition(rect, imageSize);
          }}
        />
      </LazyContainer>
    </div>
  );
}

async function checkMinimumSizeIfEnable(property: Partial<IArtworkLayerProperty>, file: File) {
  const minimumSize = property.imageUpload?.minimumSize;
  if (minimumSize?.enabled) {
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      if (
        (minimumSize.minWidth && image.width < minimumSize.minWidth) ||
        (minimumSize.minHeight && image.height < minimumSize.minHeight)
      ) {
        return false;
      }
    } catch (e) {
      console.error("图片大小检测失败", e);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return true;
}

/** Host/storefront and admin draft previews use private uploads, not public media paths. */
function ImageUpload(props: ImageUploadProps) {
  const buyer = useContext(NativeBuyerUploadContext);
  const admin = useContext(AdminCampaignPreviewContext);
  const { adminArtworkPreview } = useFormContext();
  if (buyer || admin) return <HostImageUpload {...props} buyer={buyer} />;
  if (adminArtworkPreview) return <ArtworkPreviewImageUpload {...props} />;
  return <div role="alert">当前图片上传不可用</div>;
}
export default memo(ImageUpload);
