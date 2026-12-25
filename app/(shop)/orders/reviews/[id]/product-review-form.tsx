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
import { useActionState, useEffect } from "react";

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
  const disabled = !!item.rating;

  function handleSubmit(_: Result<void> | undefined, formData: FormData) {
    return createProductReview(orderId, item.id, {
      rating: Number(formData.get("rating")),
      content: formData.get("content") as string,
      isAnonymous: formData.get("isAnonymous") === "1",
    });
  }

  const [res, formAction, isPending] = useActionState(handleSubmit, undefined);

  useEffect(() => {
    if (res?.ok === false && res.error) {
      toast.warning(res.error);
    }
  }, [res]);

  return (
    <div className={"mt-[48] flex"}>
      <ProductInfo item={item} />
      <form action={formAction} className={"ml-[30] flex-1"}>
        <div className={"mb-2.5"}>
          <Rate
            prefix={t("shop.rate")}
            suffix={(value) => {
              return <span className={"text-base text-[#feb94f]"}>{t(options[value])}</span>;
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
                "!w-[100] !border-[var(--color-border)] !text-[var(--color-text-muted)] hover:!border-[var(--color-primary)] hover:!text-[#fff]"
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
