"use client";
import { useShopT } from "@/i18n/shop/client";

import previewImages from "@/components/ui/image-preview";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import { DateFormat } from "@/lib/utils";
import { findReviews } from "@/services/product-reviews";
import { ProductReview } from "@/types/product-review";
import { StarIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import dayjs from "dayjs";
import Image from "next/image";
import UserAvatar from "@/components/ui/user-avatar";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

export default function ReviewList({ productId }: { productId?: number } = {}) {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const rating = Number(params.get("rating")) || undefined;
  const onlyWithPhotos = params.get("onlyWithPhotos") === "1";
  return (
    <FilteredReviews
      key={JSON.stringify([productId ?? id, rating, onlyWithPhotos])}
      productId={productId ?? Number(id)}
      rating={rating}
      onlyWithPhotos={onlyWithPhotos}
    />
  );
}

function FilteredReviews({
  productId,
  rating,
  onlyWithPhotos,
}: {
  productId: number;
  rating?: number;
  onlyWithPhotos: boolean;
}) {
  const t = useShopT();
  const [data, setData] = useState<Awaited<ReturnType<typeof findReviews>> | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    findReviews({ productId, rating, onlyWithPhotos }).then(
      (result) => {
        if (active) setData(result);
      },
      (reason) => {
        if (active) setError(reason);
      },
    );
    return () => {
      active = false;
    };
  }, [productId, rating, onlyWithPhotos]);
  if (error) throw error;
  if (!data) return <ShopSkeleton variant="review-list" contentOnly />;
  const { page, pages, data: reviews } = data;
  const isPending = pending;
  function loadReviews(next: number) {
    startTransition(async () => {
      const result = await findReviews({ productId, rating, onlyWithPhotos, page: next });
      setData({ ...result, data: reviews.concat(result.data) });
    });
  }

  if (!reviews.length && !isPending) {
    return (
      <div
        className={
          "shop-panel flex min-h-40 items-center justify-center p-6 text-base text-[var(--color-text-secondary)]"
        }
      >
        {t("shop.noData")}
      </div>
    );
  }

  const hasMore = page < pages;

  return (
    <>
      <ul className="space-y-3.5">
        {reviews.map((review) => (
          <ReviewItem key={review.id} review={review} />
        ))}
      </ul>

      {hasMore && (
        <button
          type="button"
          disabled={isPending}
          aria-busy={isPending}
          className="shop-option mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 text-sm font-medium text-[var(--action-text)] transition-colors hover:border-[var(--action-text)] disabled:cursor-wait disabled:opacity-70"
          onClick={() => loadReviews(page + 1)}
        >
          {t(isPending ? "shopHome.loadingToast" : "shop.moreReviews")}
        </button>
      )}
    </>
  );
}

function ReviewItem({ review }: { review: ProductReview }) {
  return (
    <li className={"shop-panel min-w-0 space-y-4 p-6"}>
      <ReviewHeader review={review} />
      <ReviewContent content={review.content} />
      <ReviewPhotos urls={review.photoUrls} />
    </li>
  );
}

function ReviewHeader({ review }: { review: ProductReview }) {
  const t = useShopT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <UserAvatar
          src={review.user.avatarUrl}
          alt={t("shop.reviewAvatar")}
          size={44}
          className="size-11 shrink-0"
        />
        <div className="min-w-0">
          <div className="break-words text-sm font-semibold text-[var(--color-text-primary)]">
            {review.user.name}
          </div>
          <time
            dateTime={new Date(review.createdAt).toISOString()}
            className="mt-1 block text-xs text-[var(--color-text-muted)]"
          >
            {dayjs(review.createdAt).format(DateFormat)}
          </time>
        </div>
      </div>
      <div
        role="img"
        aria-label={`${t("shop.rate")} ${review.rating}/5`}
        className="flex shrink-0 items-center gap-0.5"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <StarIcon
            key={index}
            aria-hidden="true"
            className={clsx(
              "size-4",
              index < review.rating ? "text-[var(--color-primary)]" : "text-[var(--color-border)]",
            )}
          />
        ))}
        <span
          aria-hidden="true"
          className="ms-1 text-xs font-medium tabular-nums text-[var(--color-text-secondary)]"
        >
          {review.rating}/5
        </span>
      </div>
    </div>
  );
}

function ReviewContent({ content }: { content: string | null }) {
  if (!content) {
    return null;
  }

  return (
    <div
      className={
        "whitespace-pre-wrap break-words text-sm leading-7 text-[var(--color-text-primary)]"
      }
    >
      {content}
    </div>
  );
}

function ReviewPhotos({ urls }: { urls: string[] }) {
  const t = useShopT();
  if (!urls.length) return null;
  const singlePhoto = urls.length === 1;
  const photoSize = singlePhoto ? 280 : 144;

  return (
    <div className="flex flex-wrap gap-2.5">
      {urls.map((url, index) => (
        <button
          key={`${url}-${index}`}
          type="button"
          aria-haspopup="dialog"
          aria-label={t("shop.reviewPhotoPreview", { index: index + 1 })}
          className={clsx(
            "block aspect-square max-w-full cursor-pointer overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--action-text)]",
            singlePhoto ? "w-[280px]" : "w-[min(144px,calc((100%_-_1.25rem)/3))]",
          )}
          onClick={() => previewImages(urls, index)}
        >
          <Image
            src={url}
            unoptimized
            alt=""
            width={photoSize}
            height={photoSize}
            className="size-full object-cover"
          />
        </button>
      ))}
    </div>
  );
}
