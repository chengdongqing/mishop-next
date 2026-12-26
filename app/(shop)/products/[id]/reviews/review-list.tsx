"use client";
import { useShopT } from "@/i18n/shop/client";

import previewImages from "@/components/ui/image-preview";
import Loading from "@/components/ui/loading";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import Rate from "@/components/ui/rate";
import { DateFormat } from "@/lib/utils";
import { findReviews } from "@/services/product-reviews";
import { ProductReview } from "@/types/product-review";
import { FaceFrownIcon, FaceSmileIcon } from "@heroicons/react/24/outline";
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
          "flex h-full items-center justify-center text-lg text-[var(--color-text-secondary)]"
        }
      >
        {t("shop.noData")}
      </div>
    );
  }

  const hasMore = page < pages;

  return (
    <>
      <ul>
        {reviews.map((review) => (
          <ReviewItem key={review.id} review={review} />
        ))}
      </ul>

      {isPending ? (
        <Loading className={"h-full min-h-[100]"} />
      ) : hasMore ? (
        <button
          className={
            "text-primary mt-3.5 flex h-[45] w-full cursor-pointer items-center justify-center bg-[var(--color-bg)]"
          }
          onClick={() => loadReviews(page + 1)}
        >
          {t("shop.moreReviews")}
        </button>
      ) : null}
    </>
  );
}

function ReviewItem({ review }: { review: ProductReview }) {
  return (
    <li className={"relative mb-3.5 bg-[var(--color-bg)] p-[40_40_46_103] last:mb-0"}>
      <ReviewHeader review={review} />
      <ReviewContent content={review.content} />
      <ReviewPhotos urls={review.photoUrls} />
    </li>
  );
}

function ReviewHeader({ review }: { review: ProductReview }) {
  const t = useShopT();
  return (
    <>
      <UserAvatar
        src={review.user.avatarUrl}
        alt={t("shop.reviewAvatar")}
        size={47}
        className="absolute top-[40px] left-[40px] size-[47px]"
      />
      <div className={"flex flex-1 justify-between"}>
        <div>
          <div className={"text-base text-[#8d665a]"}>{review.user.name}</div>
          <div className={"mt-1 text-[var(--color-text-secondary)]"}>
            {dayjs(review.createdAt).format(DateFormat)}
          </div>
        </div>
        <Rate
          disabled
          value={review.rating}
          character={(value) => {
            return value >= 3 ? (
              <FaceSmileIcon className={"w-6"} />
            ) : (
              <FaceFrownIcon className={"w-6"} />
            );
          }}
        />
      </div>
    </>
  );
}

function ReviewContent({ content }: { content: string | null }) {
  if (!content) {
    return null;
  }

  return (
    <div className={"mt-2 text-lg leading-[27px] text-[var(--color-text-secondary)]"}>
      {content}
    </div>
  );
}

function ReviewPhotos({ urls }: { urls: string[] }) {
  const singlePhoto = urls.length === 1;
  const photoSize = singlePhoto ? 330 : 160;

  return (
    <div className={"mt-3.5 grid grid-cols-4 gap-2"}>
      {urls.map((url, index) => (
        <Image
          key={url}
          src={url}
          unoptimized
          alt={"review photo"}
          width={photoSize}
          height={photoSize}
          className={clsx(
            "cursor-pointer object-cover",
            singlePhoto ? "size-[330px]" : "size-[160px]",
          )}
          onClick={() => previewImages(urls, index)}
        />
      ))}
    </div>
  );
}
