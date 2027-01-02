"use client";
import { useEffect, useRef, useState, type ContextType } from "react";
import { Button, Space, Tooltip, Upload } from "antd";
import { CloseCircleFilled, UploadOutlined } from "@ant-design/icons";
import { useFormContext } from "@pod/contexts/front/FormContext";
import {
  isNativeBuyerUploadLayer,
  placementTools,
  nativeUploadShape,
  verifiedUploadPlacement,
  nativeUploadIdValid,
  type UploadPlacement,
  type NativeUploadCrop,
} from "@pod/contracts/api/native-buyer-upload";
import { NativeBuyerUploadContext } from "@pod/features/native-product-preview/NativeBuyerUploadContext";
import type { IArtworkLayer } from "@pod/types/artwork";
import {
  blobToBase64,
  buyerImagePreview,
  canvasToBlob,
  createCanvas,
  loadImage,
} from "@pod/utils/file";
import { filterDependentLayers } from "./components/RepositionModal/filterDependentLayers";
import { handleSharedUploadReposition } from "./components/RepositionModal/handleSharedUploadReposition";
import { CropModal, PhotoIcon, RepositionModal } from "./components";
import { imageUploadStyles as styles } from "./image-upload-classes";

type Props = {
  layer: IArtworkLayer;
  cropEnabled: boolean;
  repositionEnabled: boolean;
  onChange: (url?: string) => void;
  onFileChange: (type?: string) => void;
  buyer: ContextType<typeof NativeBuyerUploadContext>;
};
/** Admin-only draft image is local and transient. Actual buyer images always use
 * the authenticated endpoint. Selections contain only the issued ID and optional placement. */
async function localPreview(file: File, crop?: NativeUploadCrop) {
  const url = await buyerImagePreview(file),
    image = await loadImage(url);
  if (
    !image.naturalWidth ||
    !image.naturalHeight ||
    image.naturalWidth * image.naturalHeight > 20_000_000
  )
    throw Error("图片尺寸超出限制");
  const width = crop?.width ?? image.naturalWidth,
    height = crop?.height ?? image.naturalHeight;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("无法读取图片");
  ctx.drawImage(image, crop?.left ?? 0, crop?.top ?? 0, width, height, 0, 0, width, height);
  return blobToBase64(await canvasToBlob(canvas));
}
export default function HostImageUpload({
  layer,
  cropEnabled,
  repositionEnabled,
  onChange,
  onFileChange,
  buyer,
}: Props) {
  const { artwork, layers, templateId, direction, langData } = useFormContext();
  const [file, setFile] = useState<File | null>(null),
    [cropOpen, setCropOpen] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [draft, setDraft] = useState<{
    uploadId?: string;
    previewUrl: string;
    replacement: boolean;
  } | null>(null);
  useEffect(() => {
    if (!draft || !buyer) return;
    const operation = Symbol();
    buyer.pending.add(operation);
    return () => {
      buyer.pending.delete(operation);
    };
  }, [draft, buyer]);
  function position(rect?: UploadPlacement) {
    Object.assign(layer.tools, placementTools(rect));
    for (const target of filterDependentLayers(layers, layer))
      handleSharedUploadReposition(target, layer);
  }
  const generation = useRef(0),
    active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      generation.current++;
    };
  }, []);
  const lang = langData?.translate;
  const labels = buyer?.labels;
  const config = layer.property.imageUpload;
  const shape = nativeUploadShape(config);
  const shapeImage = shape?.type === 1 ? shape.libraryShapeUrl : shape?.uploadShapeUrl;
  async function apply(original: File, crop?: NativeUploadCrop) {
    const sequence = ++generation.current,
      operation = Symbol();
    setPending(true);
    setError("");
    buyer?.pending.add(operation);
    try {
      const result = buyer
        ? await buyer.upload({
            artworkId: artwork.id,
            templateId: templateId!,
            layerId: layer.layer_id,
            file: original,
            crop,
          })
        : { uploadId: undefined, previewUrl: await localPreview(original, crop) };
      if (!active.current || sequence !== generation.current) return;
      if (repositionEnabled) {
        if (
          buyer &&
          (!nativeUploadIdValid(result.uploadId) ||
            result.previewUrl !== `/api/customization/buyer-uploads/${result.uploadId}/preview`)
        )
          throw Error(labels?.storage || "图片上传失败");
        setDraft({ ...result, replacement: true });
        return;
      }
      if (!layer.__uploaded_url) layer.__url = layer.url;
      layer.__nativeUploadId = result.uploadId;
      layer.__upload_error = undefined;
      onChange(result.previewUrl);
    } catch (e) {
      if (active.current && sequence === generation.current)
        setError(e instanceof Error ? e.message : labels?.storage || "图片上传失败");
    } finally {
      buyer?.pending.delete(operation);
      if (active.current && sequence === generation.current) setPending(false);
    }
  }
  async function beforeUpload(original: File) {
    setError("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(original.type) ||
      original.size > 8 * 1024 * 1024
    ) {
      setError(
        original.size > 8 * 1024 * 1024
          ? labels?.size || "图片大小超出限制"
          : labels?.format || "请选择不超过 8 MB 的 PNG、JPEG 或 WebP 图片",
      );
      return false;
    }
    if (buyer && !templateId) {
      setError(labels?.design || "设计尚未加载");
      return false;
    }
    try {
      const url = URL.createObjectURL(original);
      try {
        const image = await loadImage(url),
          width = image.naturalWidth,
          height = image.naturalHeight;
        const minimum = config?.minimumSize;
        if (!width || !height || width * height > 20_000_000)
          throw Error(labels?.size || "图片尺寸超出限制");
        if (
          !cropEnabled &&
          minimum?.enabled &&
          (width < (minimum.minWidth ?? 0) || height < (minimum.minHeight ?? 0))
        )
          throw Error(labels?.minimum || "图片分辨率低于要求");
      } finally {
        URL.revokeObjectURL(url);
      }
      if (!active.current) return false;
      if (cropEnabled) {
        setFile(original);
        setCropOpen(true);
      } else await apply(original);
    } catch (e) {
      if (active.current) {
        const message = e instanceof Error ? e.message : "";
        setError(
          labels
            ? [labels.size, labels.minimum].includes(message)
              ? message
              : labels.format
            : message || "无法读取此图片",
        );
      }
    }
    return false;
  }
  function remove() {
    generation.current++;
    if (repositionEnabled) position();
    layer.__nativeUploadId = undefined;
    onChange(layer.__url);
    layer.__uploaded_url = undefined;
    onFileChange();
    setFile(null);
    setError("");
  }
  if (!isNativeBuyerUploadLayer(layer) || repositionEnabled !== (Number(config?.type) === 3))
    return <div role="alert">此图片处理方式暂未开放</div>;
  return (
    <div>
      <div
        className={styles.image_wrapper}
        dir={direction}
        data-native-upload-preview=""
        data-has-image={!!layer.__uploaded_url}
      >
        {layer.__uploaded_url ? (
          <img src={layer.__uploaded_url} alt="" />
        ) : (
          <span aria-hidden="true">
            <PhotoIcon style={{ fontSize: 60 }} />
          </span>
        )}
        {layer.__uploaded_url && !pending && (
          <button
            type="button"
            aria-label={labels?.remove || "移除已上传照片"}
            className={styles.removeBtn}
            onClick={remove}
          >
            <CloseCircleFilled aria-hidden style={{ fontSize: 20 }} />
          </button>
        )}
      </div>
      <Space wrap>
        <Upload
          showUploadList={false}
          accept="image/png,image/jpeg,image/webp"
          beforeUpload={beforeUpload}
          disabled={pending || cropOpen || !!draft}
        >
          <Tooltip
            title={labels?.hint || "PNG、JPEG、WebP，最大 8 MB"}
            trigger={["hover", "focus"]}
            mouseEnterDelay={0.1}
          >
            <Button
              htmlType="button"
              aria-description={labels?.hint || "PNG、JPEG、WebP，最大 8 MB"}
              size="small"
              type="primary"
              icon={<UploadOutlined />}
              loading={pending}
            >
              {layer.__uploaded_url
                ? labels?.replace || lang?.choose_another_image || "更换图片"
                : labels?.choose || lang?.choose_an_image || "选择图片"}
            </Button>
          </Tooltip>
        </Upload>
        {repositionEnabled && layer.__uploaded_url && (
          <Button
            htmlType="button"
            disabled={pending}
            size="small"
            onClick={() =>
              setDraft({
                previewUrl: layer.__uploaded_url!,
                uploadId: layer.__nativeUploadId,
                replacement: false,
              })
            }
          >
            {labels?.reposition || lang?.re_customize || "重新定位"}
          </Button>
        )}
        {cropEnabled && file && layer.__uploaded_url && (
          <Button
            htmlType="button"
            size="small"
            disabled={pending}
            onClick={() => setCropOpen(true)}
          >
            {labels?.recrop || lang?.re_customize || "重新裁剪"}
          </Button>
        )}
      </Space>
      {config?.uploadRemark && <div className={styles.remark}>{config.uploadRemark}</div>}
      {error && (
        <div role="alert" className={styles.photo_error}>
          {error}
        </div>
      )}
      {draft && (
        <RepositionModal
          open
          layerId={layer.id}
          replacementUrl={draft.replacement ? draft.previewUrl : undefined}
          onCancel={() => setDraft(null)}
          onChange={(rect, size) => {
            if (!size) return;
            let placement: UploadPlacement;
            try {
              placement = verifiedUploadPlacement(rect, size);
            } catch {
              setError(labels?.size || "图片尺寸超出限制");
              setDraft(null);
              return;
            }
            if (!layer.__uploaded_url) layer.__url = layer.url;
            layer.__nativeUploadId = draft.uploadId;
            layer.__upload_error = undefined;
            position(placement);
            onChange(draft.previewUrl);
            setError("");
            setDraft(null);
          }}
        />
      )}
      {cropOpen && file && (
        <CropModal
          open
          file={file}
          aspectRatio={layer.tools.width / layer.tools.height}
          shapeImage={shapeImage}
          minimumSize={config?.minimumSize}
          onCancel={() => setCropOpen(false)}
          onChange={() => {}}
          hasImageEffects={async () => false}
          onCropSelection={(crop) => {
            setCropOpen(false);
            void apply(file, crop);
          }}
        />
      )}
    </div>
  );
}
