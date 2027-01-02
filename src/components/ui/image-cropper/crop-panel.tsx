import { createShopT } from "@/i18n/shop/messages";
import Button from "@/components/ui/button";
import CanvasCropEditor, { type CanvasCropSelection } from "crop-lattice";
import toast from "@/components/ui/toast";
import { useEffect, useRef, useState } from "react";

const boxSize = 360;

export default function CropPanel({
  file,
  onReset,
  onChange,
  onPendingChange,
  t = createShopT("zh-CN"),
}: {
  file: File;
  onReset: () => void;
  onChange: (file: File) => void | string | Promise<void | string>;
  onPendingChange?: (pending: boolean) => void;
  t?: ReturnType<typeof createShopT>;
}) {
  const src = useFileSrc(file);
  const [selection, setSelection] = useState<CanvasCropSelection | null>(null);
  const current = src && selection?.image.src === src ? selection : null;
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState("");
  const pendingRef = useRef(false);

  async function handleCrop() {
    if (!current || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError("");
    onPendingChange?.(true);
    try {
      let cropped: File;
      try {
        // The editor reports original image coordinates directly, so portrait
        // and landscape sources never include display gutters or distortions.
        cropped = await cropImage(current);
      } catch {
        setError(t("shopHome.avatarInvalidImage"));
        return;
      }
      try {
        const failure = await onChange(cropped);
        if (failure) setError(failure);
      } catch {
        setError(t("shopHome.avatarUploadFailed"));
      }
    } finally {
      pendingRef.current = false;
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <div>
      <CanvasCropEditor
        src={src}
        aspectRatio={1}
        maxWidth={boxSize}
        maxHeight={boxSize}
        label={t("shopHome.avatarCrop")}
        disabled={isPending}
        onChange={setSelection}
        onError={() => toast.warning(t("shopHome.avatarInvalidImage"))}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--color-error)]">
          {error}
        </p>
      )}
      <div className={"mt-[30] flex gap-x-5"}>
        <Button
          data-avatar-crop-action
          gray
          size="large"
          className="flex-1 rounded-[var(--control-radius)]"
          onClick={onReset}
          disabled={isPending}
        >
          {t("shopHome.reupload")}
        </Button>
        <Button
          data-avatar-crop-action
          size="large"
          disabled={!current || isPending}
          loading={isPending}
          onClick={handleCrop}
          className="flex-1 rounded-[var(--control-radius)]"
        >
          {t("shopHome.confirm")}
        </Button>
      </div>
    </div>
  );
}

async function cropImage({ image, rect }: CanvasCropSelection) {
  const canvas = new OffscreenCanvas(boxSize, boxSize);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Avatar canvas unavailable");
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, boxSize, boxSize);
  const mimeType = "image/webp";
  const blob = await canvas.convertToBlob({ type: mimeType, quality: 0.9 });
  return new File([blob], `${Date.now()}.webp`, { type: mimeType });
}

function useFileSrc(file: File) {
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return source?.file === file ? source.url : null;
}
