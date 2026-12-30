"use client";
import Image from "next/image";
import { useLayoutEffect, useState, ViewTransition } from "react";
import "./thumbnail-transition.css";
import { PhotoIcon, UserCircleIcon } from "@heroicons/react/24/outline";
export default function ProductThumbnail({
  src,
  large = false,
  avatar = false,
  transitionProductId,
  rememberTransitionSource = false,
  transitionLoading = false,
}: {
  src?: string | null;
  large?: boolean;
  avatar?: boolean;
  transitionProductId?: number;
  rememberTransitionSource?: boolean;
  transitionLoading?: boolean;
}) {
  useLayoutEffect(() => {
    if (!rememberTransitionSource || transitionProductId === undefined) return;
    rememberedSources.delete(transitionProductId);
    rememberedSources.set(transitionProductId, { src: src ?? null, loadingShown: false });
    // The source survives Activity's effect teardown while hidden. A bounded
    // browser-only cache avoids carrying data in URLs or reading the catalog again.
    if (rememberedSources.size > 100) {
      const oldest = rememberedSources.keys().next().value;
      if (oldest !== undefined) rememberedSources.delete(oldest);
    }
  }, [rememberTransitionSource, transitionProductId, src]);
  const thumbnail = <ThumbnailImage key={src ?? ""} src={src} large={large} avatar={avatar} />;
  // Name only matching catalog imagery. React assigns the browser name only
  // during async transition commits, including Activity reveal/hide.
  return transitionProductId !== undefined &&
    Number.isSafeInteger(transitionProductId) &&
    transitionProductId > 0 &&
    (rememberTransitionSource ||
      transitionLoading ||
      rememberedSources.get(transitionProductId)?.loadingShown === false) ? (
    <ViewTransition
      name={`catalog-product-${transitionProductId}`}
      default="none"
      share="catalog-product-image"
    >
      {thumbnail}
    </ViewTransition>
  ) : (
    thumbnail
  );
}
const rememberedSources = new Map<number, { src: string | null; loadingShown: boolean }>();

/** On intercepted navigation, the loading skeleton retains the exact image
 * already shown in the list. Direct visits have no source and use the normal
 * skeleton. Once the source-to-loading share commits, let the real detail
 * replace it without a second shared image transition. */
export function ProductThumbnailLoading({
  productId,
  fallback,
}: {
  productId: number;
  fallback: React.ReactNode;
}) {
  const [src] = useState(() => rememberedSources.get(productId)?.src);
  useLayoutEffect(() => {
    const source = rememberedSources.get(productId);
    if (source) source.loadingShown = true;
  }, [productId]);
  return src === undefined ? (
    fallback
  ) : (
    <ProductThumbnail src={src} transitionProductId={productId} transitionLoading />
  );
}

function ThumbnailImage({
  src,
  large,
  avatar,
}: {
  src?: string | null;
  large: boolean;
  avatar: boolean;
}) {
  const Placeholder = avatar ? UserCircleIcon : PhotoIcon;
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={
        large
          ? "grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-lg"
          : "grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-neutral-200"
      }
      style={{ backgroundColor: "white" }}
      data-product-image-surface=""
    >
      {!failed && src && /^(https?:\/\/|\/[^/])/.test(src) ? (
        <Image
          src={src}
          alt=""
          width={large ? 320 : 56}
          height={large ? 240 : 56}
          unoptimized
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Placeholder
          className={
            large
              ? avatar
                ? "size-20 text-[#757575]"
                : "size-10 text-[#757575]"
              : "size-6 text-[#757575]"
          }
          aria-hidden="true"
        />
      )}
    </div>
  );
}
