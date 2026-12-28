import {
  centerCrop,
  convertToPixelCrop,
  Crop,
  makeAspectCrop,
  PixelCrop,
  ReactCrop,
} from "@pod/components/ReactCrop";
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
import { degreesToRadians } from "@pod/utils/geometry";
import { Modal } from "antd";
import { SyntheticEvent, useEffect, useRef, useState } from "react";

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

  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [cropping, setCropping] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCrop(undefined);
    setImgSrc(null);
    setErrorMessage(null);
    if (file && open) {
      (nativeCrop ? buyerImagePreview(file) : blobToBase64(file))
        .then((base64) => {
          if (!cancelled) setImgSrc(base64);
        })
        .catch(() => {
          if (!cancelled) setErrorMessage("无法读取图片，请重新选择");
        });
    }
    return () => {
      cancelled = true;
    };
  }, [file, open, nativeCrop]);

  async function handleCrop() {
    const image = imgRef.current;
    if (!image || !image.complete || !image.naturalWidth || !crop || cropping) return;
    const pixelCrop = convertToPixelCrop(crop, image.width, image.height);
    if (pixelCrop.width <= 0 || pixelCrop.height <= 0) return;
    setCropping(true);
    setErrorMessage(null);
    try {
      if (onCropSelection) {
        const rect = nativeCropPixels(
          pixelCrop,
          { width: image.width, height: image.height },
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
      cropImage(image, canvas, pixelCrop);
      const blob = await canvasToBlob(canvas);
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

  function onImageLoad(e: SyntheticEvent<HTMLImageElement>) {
    const { width, height } = e.currentTarget;
    if (width && height)
      setCrop(centerAspectCrop(width, height, aspectRatio > 0 ? aspectRatio : width / height));
  }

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
        disabled: cropping || !imgSrc || !crop || crop.width <= 0 || crop.height <= 0,
      }}
    >
      <div style={{ padding: "10px 0", textAlign: "center" }}>
        {imgSrc && (
          <ReactCrop
            crop={crop}
            keepSelection
            minHeight={100}
            aspect={aspectRatio}
            shapeImage={shapeImage}
            onChange={(_, percentCrop) => {
              setCrop(percentCrop);
            }}
          >
            <img
              ref={imgRef}
              alt="待裁剪图片"
              src={imgSrc}
              draggable={false}
              style={{ maxWidth: "100%", maxHeight: "65vh" }}
              onLoad={onImageLoad}
              onError={() => {
                setCrop(undefined);
                setErrorMessage("图片无法显示，请重新选择");
              }}
            />
          </ReactCrop>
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

function centerAspectCrop(width: number, height: number, aspect: number) {
  return centerCrop(
    makeAspectCrop(
      {
        unit: "%",
        width: 90,
      },
      aspect,
      width,
      height,
    ),
    width,
    height,
  );
}

function cropImage(
  image: HTMLImageElement,
  canvas: OffscreenCanvas | HTMLCanvasElement,
  crop: PixelCrop,
  scale = 1,
  rotate = 0,
) {
  const ctx = canvas.getContext("2d")!;
  let scaleX = image.naturalWidth / image.width;
  let scaleY = image.naturalHeight / image.height;

  const maxDimension = 800;
  let ratio = 1;
  if (crop.width * scaleX > maxDimension || crop.height * scaleY > maxDimension) {
    ratio = Math.min(maxDimension / (crop.width * scaleX), maxDimension / (crop.height * scaleY));
    scaleX *= ratio;
    scaleY *= ratio;
  }

  canvas.width = Math.floor(crop.width * scaleX);
  canvas.height = Math.floor(crop.height * scaleY);

  ctx.imageSmoothingQuality = "high";

  const cropX = crop.x * scaleX;
  const cropY = crop.y * scaleY;

  const rotateRads = degreesToRadians(rotate);
  const centerX = image.naturalWidth / 2;
  const centerY = image.naturalHeight / 2;

  ctx.save();

  // 5) Move the crop origin to the canvas origin (0,0)
  ctx.translate(-cropX, -cropY);
  // 4) Move the origin to the center of the original position
  ctx.translate(centerX, centerY);
  // 3) Rotate around the origin
  ctx.rotate(rotateRads);
  // 2) Scale the image
  ctx.scale(scale, scale);
  // 1) Move the center of the image to the origin (0,0)
  ctx.translate(-centerX, -centerY);
  ctx.drawImage(
    image,
    0,
    0,
    image.naturalWidth,
    image.naturalHeight,
    0,
    0,
    image.naturalWidth * ratio,
    image.naturalHeight * ratio,
  );

  ctx.restore();
}
