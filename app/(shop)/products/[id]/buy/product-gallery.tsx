"use client";

import Carousel, { CarouselInstance } from "@/components/ui/carousel";
import { useProduct } from "@/contexts/product-context";
import clsx from "clsx";
import Image from "next/image";
import { useRef, useState } from "react";

export default function ProductGallery({ pictures }: { pictures: string[] }) {
  const carouselRef = useRef<CarouselInstance>(null);
  const [current, setCurrent] = useState(0);
  const { product } = useProduct();

  return (
    <div className={"relative mx-auto aspect-square w-[560px]"}>
      <Carousel ref={carouselRef} afterChange={setCurrent}>
        {pictures.map((url) => (
          <Image
            key={url}
            src={url}
            width={560}
            height={560}
            draggable={false}
            unoptimized
            alt={product.name}
            className={"aspect-square w-full object-contain"}
          />
        ))}
      </Carousel>

      <Pagination
        pictures={pictures}
        current={current}
        onChange={(index) => carouselRef.current?.to(index)}
      />
      <SwitchButton position={"left"} onClick={() => carouselRef.current?.prev()} />
      <SwitchButton position={"right"} onClick={() => carouselRef.current?.next()} />
    </div>
  );
}

function SwitchButton({ position, onClick }: { position: "left" | "right"; onClick: () => void }) {
  return (
    <button
      aria-label={position === "left" ? "上一页" : "下一页"}
      className={clsx(
        "absolute top-1/2 z-1 h-[69] w-[41] -translate-y-1/2 cursor-pointer",
        position === "left" ? "left-0 hover:!bg-left" : "right-0 hover:!bg-[-42px]",
      )}
      style={{
        background:
          position === "left"
            ? "url(https://i1.mifile.cn/f/i/2014/cn/icon/icon-slides.png) no-repeat -84px 50%"
            : "url(https://i1.mifile.cn/f/i/2014/cn/icon/icon-slides.png) no-repeat -125px 50%",
      }}
      onClick={onClick}
    />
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
  return (
    <ul className={"absolute bottom-5 z-1 flex w-full justify-center gap-x-1"}>
      {pictures.map((url, index) => (
        <li key={url}>
          <button
            type="button"
            aria-pressed={index === current}
            aria-label={`显示第 ${index + 1} 张商品图片`}
            className={clsx(
              "h-[3px] w-[50px] cursor-pointer",
              index === current ? "bg-[#a3a3a3]" : "bg-[#ccc]",
            )}
            onClick={() => onChange(index)}
          />
        </li>
      ))}
    </ul>
  );
}
