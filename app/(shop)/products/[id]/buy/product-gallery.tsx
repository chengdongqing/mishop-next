"use client";
import { useShopT } from "@/i18n/shop/client";

import Carousel, { type CarouselInstance } from "@/components/ui/carousel";
import { useProduct } from "@/contexts/product-context";
import clsx from "clsx";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { containedImage, gallerySize, zoomAt, type ImageArea } from "./gallery-zoom";

export default function ProductGallery({ pictures }: { pictures: string[] }) {
  const t = useShopT();
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [paused, setPaused] = useState(false);
  const { product } = useProduct();
  const urls = Array.from(new Set(pictures.filter((url) => url.trim())));
  const slides = urls.map((url, index) => (
    <GalleryPhoto key={url} url={url} name={product.name} active={current === index} />
  ));
  return (
    <div
      className="relative mx-auto size-[560px] overflow-hidden rounded-[var(--shop-card-radius)] ring-1 ring-[var(--color-border)] bg-white"
      onFocusCapture={(event) => setKeyboardFocus(event.target.matches(":focus-visible"))}
      onBlurCapture={() => setKeyboardFocus(false)}
    >
      {urls.length > 1 ? (
        <>
          <Carousel ref={carouselRef} autoplay={!keyboardFocus && !paused} afterChange={setCurrent}>
            {slides}
          </Carousel>
          <button
            type="button"
            aria-label={paused ? t("shop.resumeCarousel") : t("shop.pauseCarousel")}
            className="absolute end-3 bottom-12 z-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text-secondary)] hover:text-primary cursor-pointer"
            onClick={() => setPaused(!paused)}
          >
            {paused ? t("shop.resumeCarousel") : t("shop.pauseCarousel")}
          </button>
          <Pagination
            pictures={urls}
            current={current}
            onChange={(index) => carouselRef.current?.to(index)}
          />
          <SwitchButton position="left" onClick={() => carouselRef.current?.prev()} />
          <SwitchButton position="right" onClick={() => carouselRef.current?.next()} />
        </>
      ) : (
        (slides[0] ?? <MissingPhoto name={product.name} />)
      )}
    </div>
  );
}

function MissingPhoto({ name }: { name: string }) {
  const t = useShopT();
  return (
    <div
      role="img"
      aria-label={name + " · " + t("shop.imageUnavailable")}
      className="grid size-full place-items-center rounded-lg bg-neutral-50 text-sm text-neutral-500"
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
    <ul className={"absolute bottom-2 z-1 flex w-full justify-center gap-x-1"}>
      {pictures.map((url, index) => (
        <li key={url}>
          <button
            type="button"
            aria-pressed={index === current}
            aria-label={t("shop.viewImage", { n: index + 1 })}
            className="grid h-9 w-12 cursor-pointer place-items-center rounded-lg"
            onClick={() => onChange(index)}
          >
            <span
              aria-hidden="true"
              className={clsx(
                "h-1 w-9 rounded-full",
                index === current ? "bg-[#ff6700]" : "bg-[#c6c6c6]",
              )}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
