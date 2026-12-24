"use client";

import Carousel, { type CarouselInstance } from "@/components/ui/carousel";
import { useProduct } from "@/contexts/product-context";
import clsx from "clsx";
import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { containedImage, gallerySize, zoomAt, type ImageArea } from "./gallery-zoom";

export default function ProductGallery({ pictures }: { pictures: string[] }) {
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
      className="relative mx-auto size-[560px]"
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
            aria-label={paused ? "继续商品图片轮播" : "暂停商品图片轮播"}
            className="absolute right-2 bottom-10 z-2 rounded bg-white/90 px-2 py-1 text-xs text-neutral-600 hover:text-primary cursor-pointer"
            onClick={() => setPaused(!paused)}
          >
            {paused ? "继续轮播" : "暂停轮播"}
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
  return (
    <div
      role="img"
      aria-label={name + "，图片暂不可用"}
      className="grid size-full place-items-center rounded-lg bg-neutral-50 text-sm text-neutral-500"
    >
      商品图片暂不可用
    </div>
  );
}

function GalleryPhoto({ url, name, active }: { url: string; name: string; active: boolean }) {
  const [area, setArea] = useState<ImageArea | null>(null);
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-square w-full overflow-hidden">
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
        aria-label="放大商品图片，按回车切换，方向键移动，Esc 退出"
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
  return (
    <button
      type="button"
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
