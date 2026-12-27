"use client";
import { useShopT } from "@/i18n/shop/client";

import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import { Banner } from "@/types/banner";
import clsx from "clsx";
import Image from "next/image";
import { RefObject, useRef, useState } from "react";
const carouselArrow =
  "absolute top-1/2 z-10 h-[69px] w-[41px] -translate-y-1/2 cursor-pointer [background-image:url(https://i1.mifile.cn/f/i/2014/cn/icon/icon-slides.png)] bg-no-repeat rtl:-scale-x-100";
import { useReducedMotion } from "motion/react";

export default function HeroCarousel({ banners }: { banners: Banner[] }) {
  const t = useShopT();
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const [manual, setManual] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div
      className="relative h-full w-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <Carousel
        ref={carouselRef}
        autoplay={!manual && !hovered && !focused && !reduceMotion}
        interval={6000}
        duration={800}
        afterChange={setCurrent}
      >
        {banners.map((banner, index) => (
          <a
            key={banner.src}
            href={banner.href}
            target={banner.target}
            rel="noopener noreferrer nofollow"
          >
            <Image
              src={banner.src}
              alt={t("shopHome.heroAlt", { n: index + 1 })}
              width={1226}
              height={460}

              loading={index === 0 ? "eager" : "lazy"}
              unoptimized
            />
          </a>
        ))}
      </Carousel>

      <CarouselControls
        banners={banners}
        carouselRef={carouselRef}
        current={current}
        onManual={() => setManual(true)}
      />
    </div>
  );
}

function CarouselControls({
  banners,
  carouselRef,
  current,
  onManual,
}: {
  banners: Banner[];
  carouselRef: RefObject<CarouselInstance | null>;
  current: number;
  onManual: () => void;
}) {
  const t = useShopT();
  return (
    <>
      <button
        type="button"
        data-shop-hero-arrow="previous"
        aria-label={t("shopHome.heroPrev")}
        className={clsx(
          carouselArrow,
          "start-[234px] bg-[position:-84px_50%] hover:bg-[position:0_50%]",
        )}
        onClick={() => {
          onManual();
          carouselRef.current?.prev();
        }}
      />
      <button
        type="button"
        data-shop-hero-arrow="next"
        aria-label={t("shopHome.heroNext")}
        className={clsx(
          carouselArrow,
          "end-0 bg-[position:-125px_50%] hover:bg-[position:-42px_50%]",
        )}
        onClick={() => {
          onManual();
          carouselRef.current?.next();
        }}
      />
      <ul className={"absolute end-[104px] bottom-5 z-10 flex"}>
        {banners.map((item, index) => (
          <li key={item.src}>
            <button
              type="button"
              aria-pressed={index === current}
              aria-label={t("shopHome.heroSlide", { n: index + 1 })}
              className={clsx(
                "mx-1 h-[10] w-[10] cursor-pointer rounded-[10] border-2 border-[hsla(0,0%,100%,.3)]",
                "bg-[rgba(0,0,0,.4)] hover:border-[rgba(0,0,0,.4)] hover:bg-[hsla(0,0%,100%,.4)]",
                {
                  "!border-[rgba(0,0,0,.4)] !bg-[hsla(0,0%,100%,.4)]": index === current,
                },
              )}
              onClick={() => {
                onManual();
                carouselRef.current?.to(index);
              }}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
