"use client";
import { useShopT } from "@/i18n/shop/client";

import Carousel, { type CarouselInstance } from "@/components/ui/carousel";
import { orderedGallery } from "@/modules/customization/presentation-gallery-order";
import { useProduct } from "@/contexts/product-context";
import clsx from "clsx";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { containedImage, gallerySize, zoomAt, type ImageArea } from "./gallery-zoom";

export type LiveGallerySlide = {
  id: string;
  label: string;
  sourceUrl?: string;
  slide: ReactNode;
  thumbnail: ReactNode;
};

export default function ProductGallery({
  pictures,
  live = [],
  order,
  hiddenPictures = [],
  onPreviewSelection,
  compact = false,
}: {
  pictures: string[];
  live?: LiveGallerySlide[];
  order?: string[];
  hiddenPictures?: string[];
  onPreviewSelection?: (id: string | null) => void;
  compact?: boolean;
}) {
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const { product } = useProduct();
  const t = useShopT();
  const originalUrls = Array.from(new Set(pictures.filter((url) => url.trim())));
  const associated = new Set(live.flatMap((item) => (item.sourceUrl ? [item.sourceUrl] : [])));
  const hidden = new Set(hiddenPictures);
  const urls = originalUrls.filter((url) => !associated.has(url) && !hidden.has(url));
  const liveBySource = new Map<string, LiveGallerySlide[]>();
  for (const item of live)
    if (item.sourceUrl) {
      const scenes = liveBySource.get(item.sourceUrl) ?? [];
      scenes.push(item);
      liveBySource.set(item.sourceUrl, scenes);
    }
  const liveItem = (item: LiveGallerySlide) => ({
    key: item.id,
    name: item.label,
    slide: (
      <div key={item.id} className="grid size-full place-items-center overflow-hidden">
        {item.slide}
      </div>
    ),
    thumbnail: item.thumbnail,
  });
  const catalogItem = (url: string) => ({
    key: "catalog:" + url,
    name: t("shop.viewImage", { n: originalUrls.indexOf(url) + 1 }),
    slide: null,
    thumbnail: (
      <Image
        src={url}
        alt=""
        width={64}
        height={64}
        unoptimized
        className="size-full object-contain"
      />
    ),
    url,
  });
  // The explicit published order wins. Without it, a source-associated model
  // occupies the original catalog image's position; unknown source models
  // retain their configured order without destroying unrelated catalog images.
  const fallback = [
    ...live
      .filter((item) => !item.sourceUrl || !originalUrls.includes(item.sourceUrl))
      .map(liveItem),
    ...originalUrls.flatMap<ReturnType<typeof liveItem> | ReturnType<typeof catalogItem>>((url) =>
      liveBySource.has(url)
        ? liveBySource.get(url)!.map(liveItem)
        : urls.includes(url)
          ? [catalogItem(url)]
          : [],
    ),
  ];
  const remappedOrder = order?.flatMap((key) =>
    key.startsWith("catalog:") && liveBySource.has(key.slice(8))
      ? liveBySource.get(key.slice(8))!.map((item) => item.id)
      : [key],
  );
  const gallery = orderedGallery(fallback, remappedOrder);
  const activePreview = gallery[current]?.key;
  const currentLive =
    activePreview && live.some((item) => item.id === activePreview) ? activePreview : null;
  useEffect(() => onPreviewSelection?.(currentLive), [onPreviewSelection, currentLive]);
  const slides = gallery.map(
    (item, index) =>
      item.slide ?? (
        <GalleryPhoto
          key={item.key}
          url={"url" in item ? item.url : ""}
          name={product.name}
          active={!compact && current === index}
        />
      ),
  );
  const frame = (
    <div
      className={clsx(
        "relative ms-0 me-auto overflow-hidden rounded-[var(--shop-card-radius)] ring-1 ring-[var(--color-border)] bg-white",
        live.length || compact
          ? "aspect-square w-full max-w-[560px]"
          : "size-[560px] self-start lg:sticky lg:top-[81px] [@media(max-height:739px)]:static",
      )}
      onFocusCapture={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
      onBlurCapture={() => setKeyboardFocus(false)}
    >
      {slides.length > 1 ? (
        <>
          <Carousel
            ref={carouselRef}
            autoplay={!live.length && !keyboardFocus}
            afterChange={setCurrent}
          >
            {slides}
          </Carousel>
          {!live.length && (
            <Pagination
              pictures={urls}
              current={current}
              onChange={(index) => carouselRef.current?.to(index)}
            />
          )}
          <SwitchButton position="left" onClick={() => carouselRef.current?.prev()} />
          <SwitchButton position="right" onClick={() => carouselRef.current?.next()} />
        </>
      ) : (
        (slides[0] ?? <MissingPhoto name={product.name} />)
      )}
    </div>
  );
  if (!live.length) return frame;
  return (
    <div
      className="min-w-0 self-start lg:sticky lg:top-[81px] [@media(max-height:739px)]:static"
      data-live-product-gallery
    >
      {frame}
      <div
        className="mt-3 flex w-full max-w-[560px] flex-wrap justify-start gap-2"
        data-live-gallery-thumbnails
      >
        {gallery.map((item, index) => (
          <button
            key={item.key}
            type="button"
            aria-label={item.name}
            aria-pressed={current === index}
            className="grid size-16 shrink-0 place-items-center overflow-hidden cursor-pointer rounded-lg border border-[var(--color-border)] bg-white aria-pressed:border-[var(--action-text)]"
            onClick={() => carouselRef.current?.to(index)}
          >
            {item.thumbnail}
          </button>
        ))}
      </div>
    </div>
  );
}

function MissingPhoto({ name }: { name: string }) {
  const t = useShopT();
  return (
    <div
      role="img"
      aria-label={name + " · " + t("shop.imageUnavailable")}
      className="grid size-full place-items-center rounded-lg bg-[var(--color-bg-secondary)] text-sm text-[var(--color-text-muted)]"
    >
      {t("shop.imageUnavailable")}
    </div>
  );
}

function GalleryPhoto({ url, name, active }: { url: string; name: string; active: boolean }) {
  const [area, setArea] = useState<ImageArea | null>(null);
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-square w-full overflow-hidden" data-shop-media-surface="">
      {failed ? (
        <MissingPhoto name={name} />
      ) : (
        <>
          <Image
            src={url}
            fill
            draggable={false}
            unoptimized
            alt={name}
            className="size-full object-contain"
            onLoad={({ currentTarget: img }) =>
              setArea(containedImage(img.naturalWidth, img.naturalHeight))
            }
            onError={() => setFailed(true)}
          />
          {active && area && <Magnifier area={area} url={url} />}
        </>
      )}
    </div>
  );
}

const offsets: Record<string, [number, number]> = {
  ArrowLeft: [-28, 0],
  ArrowRight: [28, 0],
  ArrowUp: [0, -28],
  ArrowDown: [0, 28],
};
function Magnifier({ area, url }: { area: ImageArea; url: string }) {
  const t = useShopT();
  const [view, setView] = useState<ReturnType<typeof zoomAt> | null>(null);
  function follow(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width,
      y = (event.clientY - rect.top) / rect.height;
    setView(
      x < 0 || x > 1 || y < 0 || y > 1
        ? null
        : zoomAt(area, area.left + x * area.width, area.top + y * area.height),
    );
  }
  function reset() {
    setView(null);
  }
  return (
    <>
      <button
        type="button"
        style={area}
        className="absolute aria-pressed:cursor-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        aria-label={t("shop.zoomImage")}
        aria-pressed={!!view}
        onPointerEnter={follow}
        onPointerMove={follow}
        onPointerLeave={reset}
        onPointerCancel={reset}
        onBlur={reset}
        onClick={(event) => {
          if (event.detail === 0)
            setView(view ? null : zoomAt(area, gallerySize / 2, gallerySize / 2));
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            reset();
            return;
          }
          if (!view || !Object.hasOwn(offsets, event.key)) return;
          event.preventDefault();
          const [dx, dy] = offsets[event.key];
          setView(zoomAt(area, view.left + view.width / 2 + dx, view.top + view.height / 2 + dy));
        }}
      />
      {view && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full bg-white bg-no-repeat shadow-lg ring-2 ring-white"
          style={{ ...view, backgroundImage: "url(" + JSON.stringify(url) + ")" }}
        />
      )}
    </>
  );
}

function SwitchButton({ position, onClick }: { position: "left" | "right"; onClick: () => void }) {
  const t = useShopT();
  return (
    <button
      type="button"
      aria-label={position === "left" ? t("shop.previous") : t("shop.next")}
      className={clsx(
        "absolute top-1/2 z-1 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-neutral-200 bg-white/95 text-[#333] shadow-sm hover:bg-white hover:text-primary",
        position === "left" ? "start-3" : "end-3",
      )}
      onClick={onClick}
    >
      {position === "left" ? (
        <ChevronLeftIcon className="size-5 rtl:rotate-180" />
      ) : (
        <ChevronRightIcon className="size-5 rtl:rotate-180" />
      )}
    </button>
  );
}

function Pagination({
  pictures,
  current,
  onChange,
}: {
  pictures: string[];
  current: number;
  onChange: (index: number) => void;
}) {
  const t = useShopT();
  return (
    <ul
      data-gallery-pagination=""
      className="absolute inset-x-0 bottom-2 z-1 mx-auto flex w-max max-w-[min(320px,calc(100%_-_24px))] justify-center"
    >
      {pictures.map((url, index) => (
        <li key={url} className="w-12 min-w-0 shrink">
          <button
            type="button"
            aria-pressed={index === current}
            aria-label={t("shop.viewImage", { n: index + 1 })}
            className="grid h-9 w-full cursor-pointer place-items-center rounded-lg"
            onClick={() => onChange(index)}
          >
            <span
              aria-hidden="true"
              className={clsx(
                "h-1 w-3/4 max-w-9 rounded-full",
                index === current ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]",
              )}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
