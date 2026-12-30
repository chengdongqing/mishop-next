"use client";
import type { ShopKey } from "@/i18n/shop/messages";
import { useShopT } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import Rate from "@/components/ui/rate";
import Textarea from "@/components/ui/textarea";
import toast from "@/components/ui/toast";
import { Result } from "@/lib/result";
import { createProductReview } from "@/services/product-reviews";
import ProductImage from "@/components/ui/product-image";
import { useActionState, useEffect, useRef, useState } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { reviewPhotoLimits } from "@/modules/reviews/rules";
import previewImages from "@/components/ui/image-preview";
import { Tooltip } from "antd";

interface Props {
  orderId: number;
  item: {
    id: number;
    name: string;
    pictureUrl: string;
    rating?: number;
    content?: string | null;
    photoUrls?: string[] | null;
    isAnonymous?: boolean;
  };
}

export default function ProductReviewForm({ orderId, item }: Props) {
  const t = useShopT();
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const selected = useRef(photos);
  const input = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState<ShopKey | null>(null);

  function handleSubmit(_: Result<void> | undefined, formData: FormData) {
    const photoForm = new FormData();
    for (const photo of selected.current) photoForm.append("photo", photo.file);
    return createProductReview(
      orderId,
      item.id,
      {
        rating: Number(formData.get("rating")),
        content: formData.get("content") as string,
        isAnonymous: formData.get("isAnonymous") === "1",
      },
      photoForm,
    );
  }

  const [res, formAction, isPending] = useActionState(handleSubmit, undefined);
  const disabled = !!item.rating || res?.ok === true;

  useEffect(() => {
    if (res?.ok === false && res.error) {
      if (res.error.startsWith("review_photo_")) {
        setPhotoError(
          res.error === "review_photo_limit"
            ? "shop.reviewPhotoLimit"
            : res.error === "review_photo_storage"
              ? "shop.reviewPhotoStorage"
              : "shop.reviewPhotoInvalid",
        );
      } else {
        toast.warning(res.error);
      }
    }
  }, [res]);
  useEffect(
    () => () => {
      for (const photo of selected.current) URL.revokeObjectURL(photo.url);
    },
    [],
  );

  function choose(files: FileList | null) {
    if (!files?.length || disabled || isPending) return;
    const incoming = Array.from(files);
    if (
      incoming.some(
        (file) => !file.size || !["image/png", "image/jpeg", "image/webp"].includes(file.type),
      )
    ) {
      setPhotoError("shop.reviewPhotoInvalid");
      return;
    }
    const all = [...selected.current.map((photo) => photo.file), ...incoming];
    if (
      all.length > reviewPhotoLimits.count ||
      all.some((file) => file.size > reviewPhotoLimits.fileBytes) ||
      all.reduce((n, file) => n + file.size, 0) > reviewPhotoLimits.totalBytes
    ) {
      setPhotoError("shop.reviewPhotoLimit");
      return;
    }
    selected.current = [
      ...selected.current,
      ...incoming.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ];
    setPhotos(selected.current);
    setPhotoError(null);
  }
  function remove(index: number) {
    if (disabled || isPending) return;
    const photo = selected.current[index];
    if (!photo) return;
    URL.revokeObjectURL(photo.url);
    selected.current = selected.current.filter((_, i) => i !== index);
    setPhotos(selected.current);
    setPhotoError(null);
  }
  const urls = item.rating ? (item.photoUrls ?? []) : photos.map((photo) => photo.url);

  return (
    <div className={"mt-[48] flex"}>
      <ProductInfo item={item} />
      <form action={formAction} className={"ms-[30px] flex-1"}>
        <div className={"mb-2.5"}>
          <Rate
            prefix={t("shop.rate")}
            suffix={(value) => {
              return (
                <span className={"text-base text-[var(--action-text)]"}>{t(options[value])}</span>
              );
            }}
            disabled={disabled}
            name={"rating"}
            value={item.rating}
          />
        </div>
        <div>
          <Textarea
            withPrefix
            name={"content"}
            disabled={disabled}
            value={item?.content ?? undefined}
            placeholder={t("shop.reviewPlaceholder") + "\n" + t("shop.privacyReview")}
            className={"!text-sm"}
          />
          {(!disabled || urls.length > 0) && (
            <div role="group" aria-label={t("shop.reviewPhotos")} className="mt-4 space-y-2">
              <div className="flex flex-wrap gap-3">
                {urls.map((url, index) => (
                  <div key={index} className="relative size-20">
                    <button
                      type="button"
                      aria-label={t("shop.reviewPhotoPreview", { index: index + 1 })}
                      className="size-full cursor-pointer overflow-hidden rounded-md border border-[var(--color-border)] bg-[#fff]"
                      onClick={() => previewImages(urls, index)}
                    >
                      <img alt="" src={url} className="size-full object-contain" />
                    </button>
                    {!disabled && (
                      <button
                        type="button"
                        disabled={isPending}
                        aria-label={t("shop.reviewPhotoRemove", { index: index + 1 })}
                        className="absolute -end-1.5 -top-1.5 z-1 grid size-5 cursor-pointer place-items-center rounded-full bg-[var(--color-bg)] text-[var(--color-text-secondary)] shadow-sm hover:text-[var(--color-error)]"
                        onClick={() => remove(index)}
                      >
                        <XMarkIcon className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
                {!disabled && photos.length < reviewPhotoLimits.count && (
                  <>
                    <input
                      ref={input}
                      type="file"
                      multiple
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(event) => {
                        choose(event.currentTarget.files);
                        event.currentTarget.value = "";
                      }}
                    />
                    <Tooltip
                      title={t("shop.reviewPhotoFormats") + " · " + t("shop.reviewPhotoLimit")}
                      trigger={["hover", "focus"]}
                      mouseEnterDelay={0.1}
                    >
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => input.current?.click()}
                        aria-description={
                          t("shop.reviewPhotoFormats") + " · " + t("shop.reviewPhotoLimit")
                        }
                        aria-label={t("shop.reviewPhotoAdd")}
                        className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-[var(--control-border)] text-xs text-[var(--color-text-secondary)] hover:border-[var(--action-text)] disabled:cursor-not-allowed"
                      >
                        <PlusIcon className="size-6" aria-hidden />
                        {t("shop.reviewPhotoAdd")}
                      </button>
                    </Tooltip>
                  </>
                )}
              </div>
              {photoError && (
                <p role="alert" className="text-xs text-[var(--color-error)]">
                  {t(photoError)}
                </p>
              )}
            </div>
          )}
          <div className={"mt-3.5 flex justify-end gap-x-[30]"}>
            <Checkbox
              name={"isAnonymous"}
              value={"1"}
              disabled={disabled}
              checked={item?.isAnonymous}
            >
              {t("shop.anonymousReview")}
            </Checkbox>
            <Button
              outlined
              size={"small"}
              type={"submit"}
              loading={isPending}
              disabled={disabled}
              className={
                "!w-[100px] !border-[var(--color-border)] !text-[var(--color-text-muted)] hover:!border-[var(--color-primary)] hover:!text-[#fff]"
              }
            >
              {t("shop.submitReview")}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

function ProductInfo({ item }: Pick<Props, "item">) {
  return (
    <div>
      <ProductImage
        src={item.pictureUrl}
        alt={item.name}
        width={120}
        height={120}
        className={"border-primary size-[120px] border-1 object-contain"}
      />
      <h4 className={"mt-2.5 w-[120] text-center"}>{item.name}</h4>
    </div>
  );
}

const options: Record<number, ShopKey> = {
  1: "shop.rating1" as const,
  2: "shop.rating2" as const,
  3: "shop.rating3" as const,
  4: "shop.rating4" as const,
  5: "shop.rating5" as const,
};
