import CanvasCropEditor, { type CanvasCropSelection } from "@/components/ui/canvas-crop-editor";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { nativeCropPixels } from "@pod/contracts/api/native-buyer-upload";
import {
  blobToBase64,
  blobToFile,
  buyerImagePreview,
  canvasToBlob,
  createCanvas,
  loadImage,
} from "@pod/utils/file";
import { Modal } from "antd";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type minimumSizeType =
  | {
      enabled: boolean;
      minWidth?: number | undefined;
      minHeight?: number | undefined;
    }
  | undefined;

export function CropModal({
  open,
  file,
  shapeImage,
  aspectRatio,
  minimumSize,
  onCancel,
  onChange,
  onCropSelection,
  hasImageEffects,
  upload_error,
}: {
  open?: boolean;
  file?: File | null;
  shapeImage?: string;
  aspectRatio: number;
  minimumSize: minimumSizeType;
  onCancel(): void;
  onChange(file: File): void | Promise<void>;
  onCropSelection?(rect: { left: number; top: number; width: number; height: number }): void;
  hasImageEffects(file: File): Promise<boolean>;
  upload_error?: string;
}) {
  const context = useFormContext();
  const lang = context.langData?.translate;
  const nativeCrop = !!onCropSelection;

  // Associate each load, crop selection and error with this specific file and
  // modal opening. A new file/recrop immediately invalidates stale state without
  // cascading synchronous state resets inside the image-loading effect.
  const request = useMemo(() => ({ file, open, nativeCrop }), [file, open, nativeCrop]);
  type Request = typeof request;
  const [loaded, setLoaded] = useState<{ request: Request; src: string } | null>(null);
  const imgSrc = loaded?.request === request ? loaded.src : null;
  const selectionRef = useRef<{ request: Request; selection: CanvasCropSelection } | null>(null);
  const [readyRequest, setReadyRequest] = useState<Request | null>(null);
  const selectionReady = readyRequest === request;
  // Pointer movement stays inside the canvas editor; avoid re-rendering the
  // entire modal for every selection update.
  const updateSelection = useCallback(
    (selection: CanvasCropSelection | null) => {
      if (selection && selection.rect.width > 0 && selection.rect.height > 0) {
        selectionRef.current = { request, selection };
        setReadyRequest(request);
      } else {
        if (selectionRef.current?.request === request) selectionRef.current = null;
        setReadyRequest((current) => (current === request ? null : current));
      }
    },
    [request],
  );

  const [cropping, setCropping] = useState(false);
  const [failure, setFailure] = useState<{ request: Request; message: string } | null>(null);
  const errorMessage = failure?.request === request ? failure.message : null;
  const setErrorMessage = useCallback(
    (message: string | null) => {
      setFailure(message ? { request, message } : null);
    },
    [request],
  );

  useEffect(() => {
    let cancelled = false;
    if (request.file && request.open) {
      (request.nativeCrop ? buyerImagePreview(request.file) : blobToBase64(request.file))
        .then((base64) => {
          if (!cancelled) setLoaded({ request, src: base64 });
        })
        .catch(() => {
          if (!cancelled) setErrorMessage("无法读取图片，请重新选择");
        });
    }
    return () => {
      cancelled = true;
    };
  }, [request, setErrorMessage]);

  async function handleCrop() {
    const current = selectionRef.current;
    if (current?.request !== request || cropping) return;
    const { selection } = current;
    const { image, rect: pixelCrop } = selection;
    if (!image.complete || !image.naturalWidth || !image.naturalHeight) return;
    if (
      ![pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height].every(Number.isFinite) ||
      pixelCrop.width <= 0 ||
      pixelCrop.height <= 0
    )
      return;
    setCropping(true);
    setErrorMessage(null);
    try {
      if (onCropSelection) {
        const rect = nativeCropPixels(
          pixelCrop,
          { width: image.naturalWidth, height: image.naturalHeight },
          { width: image.naturalWidth, height: image.naturalHeight },
          aspectRatio,
        );
        const { width, height } = rect;
        if (
          width <= 0 ||
          height <= 0 ||
          (minimumSize?.enabled &&
            (width < (minimumSize.minWidth ?? 0) || height < (minimumSize.minHeight ?? 0)))
        ) {
          setErrorMessage("裁剪范围或图片分辨率不符合要求");
          return;
        }
        onCropSelection(rect);
        return;
      }
      const canvas = createCanvas(0, 0);
      let blob: Blob;
      try {
        cropImage(image, canvas, pixelCrop);
        blob = await canvasToBlob(canvas);
      } finally {
        canvas.width = canvas.height = 0;
      }
      const newFile = blobToFile(blob, Date.now() + ".webp");
      if (newFile.size / 1024 / 1024 > 10) {
        setErrorMessage(lang?.upload_image_normal_tips || "The file size cannot exceed 10 MB");
      } else if (await hasImageEffects(newFile)) {
        setErrorMessage(upload_error || "无法应用图片效果");
      } else if (!(await checkMinimumSizeIfEnable(newFile))) {
        setErrorMessage(
          (
            lang?.crop_size_error ||
            "Your photo does not meet the minimum resolution requirement. Please crop a photo larger than %s"
          ).replace("%s", `${minimumSize?.minWidth || 0}x${minimumSize?.minHeight || 0}`),
        );
      } else {
        await onChange(newFile);
      }
    } catch {
      setErrorMessage("图片裁剪失败，请重新选择或调整裁剪区域");
    } finally {
      setCropping(false);
    }
  }

  async function checkMinimumSizeIfEnable(file: File) {
    if (minimumSize?.enabled) {
      try {
        const src = await blobToBase64(file);
        const image = await loadImage(src);
        if (
          (minimumSize.minWidth && image.width < minimumSize.minWidth) ||
          (minimumSize.minHeight && image.height < minimumSize.minHeight)
        ) {
          return false;
        }
      } catch (e) {
        console.error("图片大小检测失败", e);
      }
    }
    return true;
  }

  const handleImageError = useCallback(() => {
    updateSelection(null);
    setErrorMessage("图片无法显示，请重新选择");
  }, [updateSelection, setErrorMessage]);

  return (
    <Modal
      open={open}
      title="裁剪图片"
      width={"450px"}
      destroyOnHidden
      closeIcon={false}
      mask={{ closable: false }}
      okText={lang?.ok || "Select"}
      cancelText={lang?.cancel || "Cancel"}
      onCancel={onCancel}
      onOk={handleCrop}
      styles={{
        wrapper: {
          height: "100vh",
          zIndex: 2000,
        },
      }}
      cancelButtonProps={{
        size: "middle",
        disabled: cropping,
      }}
      okButtonProps={{
        size: "middle",
        loading: cropping,
        disabled: cropping || !imgSrc || !selectionReady,
      }}
    >
      <div style={{ padding: "10px 0", textAlign: "center" }}>
        {imgSrc && (
          <CanvasCropEditor
            src={imgSrc}
            aspectRatio={aspectRatio > 0 ? aspectRatio : undefined}
            shapeSrc={shapeImage}
            label="待裁剪图片"
            disabled={cropping}
            onChange={updateSelection}
            onError={handleImageError}
          />
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          style={{
            color: "#b42318",
            fontStyle: "italic",
            fontSize: "12px",
          }}
        >
          {errorMessage}
        </div>
      )}
    </Modal>
  );
}

/** The single-canvas editor reports original-image coordinates independent
 * of viewport size and device pixel ratio. Export only that rectangular
 * source region; the shape overlay is an editor preview, as before. */
function cropImage(
  image: HTMLImageElement,
  canvas: OffscreenCanvas | HTMLCanvasElement,
  crop: CanvasCropSelection["rect"],
) {
  const ratio = Math.min(1, 800 / Math.max(crop.width, crop.height));
  canvas.width = Math.max(1, Math.floor(crop.width * ratio));
  canvas.height = Math.max(1, Math.floor(crop.height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Crop canvas unavailable");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
}
