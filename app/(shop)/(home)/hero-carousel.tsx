"use client";

import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import { Banner } from "@/types/banner";
import clsx from "clsx";
import Image from "next/image";
import { RefObject, useRef, useState } from "react";
import styles from "./styles.module.css";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";
import { useReducedMotion } from "motion/react";

export default function HeroCarousel({ banners }: { banners: Banner[] }) {
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className={"relative h-full w-full"}>
      <Carousel
        ref={carouselRef}
        autoplay={!paused && !reduceMotion}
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
              alt={`商城推荐 ${index + 1}`}
              width={1226}
              height={460}

              loading={index === 0 ? "eager" : "lazy"}
              unoptimized
            />
          </a>
        ))}
      </Carousel>

      {banners.length > 1 && !reduceMotion && (
        <button
          type="button"
          aria-label={paused ? "继续推荐轮播" : "暂停推荐轮播"}
          className="absolute bottom-3 right-16 z-10 flex size-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
          onClick={() => setPaused(!paused)}
        >
          {paused ? (
            <PlayIcon aria-hidden="true" className="size-4" />
          ) : (
            <PauseIcon aria-hidden="true" className="size-4" />
          )}
        </button>
      )}
      <CarouselControls banners={banners} carouselRef={carouselRef} current={current} />
    </div>
  );
}

function CarouselControls({
  banners,
  carouselRef,
  current,
}: {
  banners: Banner[];
  carouselRef: RefObject<CarouselInstance | null>;
  current: number;
}) {
  return (
    <>
      <button
        type="button"
        aria-label="上一页"
        className={clsx(styles.carouselBtn, styles.prev)}
        onClick={() => carouselRef.current?.prev()}
      />
      <button
        type="button"
        aria-label="下一页"
        className={clsx(styles.carouselBtn, styles.next)}
        onClick={() => carouselRef.current?.next()}
      />
      <ul className={"absolute right-[104px] bottom-5 z-10 flex"}>
        {banners.map((item, index) => (
          <li key={item.src}>
            <button
              type="button"
              aria-pressed={index === current}
              aria-label={`显示第 ${index + 1} 张推荐`}
              className={clsx(
                "mx-1 h-[10] w-[10] cursor-pointer rounded-[10] border-2 border-[hsla(0,0%,100%,.3)]",
                "bg-[rgba(0,0,0,.4)] hover:border-[rgba(0,0,0,.4)] hover:bg-[hsla(0,0%,100%,.4)]",
                {
                  "!border-[rgba(0,0,0,.4)] !bg-[hsla(0,0%,100%,.4)]": index === current,
                },
              )}
              onClick={() => carouselRef.current?.to(index)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
