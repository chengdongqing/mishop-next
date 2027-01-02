"use client";
import * as React from "react";
import {
  defaultWrap,
  drawWrapDesign,
  textureWidth,
  textureHeight,
  type WrapState,
  type WrapRenderer,
} from "./surface";
import { createWrapGpu } from "./gpu";
import { createWrapFallback } from "./fallback";

type WrapLocale = "zh-CN" | "zh-TW" | "en" | "ar";
const words = {
  "zh-CN": {
    tag: "曲面实验 · 概念展示",
    title: "设计，不止停留在平面。",
    desc: "用圆柱曲面的真实 UV 坐标，让二维图案自然贴合杯身。",
    rotation: "旋转角度",
    curve: "曲面贴合",
    flat: "线性映射",
    round: "圆柱映射",
    upload: "选择本地设计图片",
    reset: "恢复示例",
    preview: "原始平面设计",
    view: "曲面实时预览",
    drag: "左右拖动杯身，或使用旋转滑块",
    error: "请选择不超过 10 MB 的 PNG、JPEG 或 WebP 图片。",
    privacy: "图片只在当前浏览器处理，不上传服务器。此为概念效果展示。",
  },
  "zh-TW": {
    tag: "曲面實驗 · 概念展示",
    title: "設計，不只停留在平面。",
    desc: "以圓柱曲面的真實 UV 座標，讓二維圖案自然貼合杯身。",
    rotation: "旋轉角度",
    curve: "曲面貼合",
    flat: "線性映射",
    round: "圓柱映射",
    upload: "選擇本機設計圖片",
    reset: "恢復範例",
    preview: "原始平面設計",
    view: "曲面即時預覽",
    drag: "左右拖動杯身，或使用旋轉滑桿",
    error: "請選擇不超過 10 MB 的 PNG、JPEG 或 WebP 圖片。",
    privacy: "圖片僅在當前瀏覽器處理，不上傳伺服器。此為概念效果展示。",
  },
  en: {
    tag: "SURFACE LAB · CONCEPT STUDY",
    title: "Design beyond the flat.",
    desc: "Real cylindrical UV coordinates wrap a flat image naturally around the surface.",
    rotation: "Rotation",
    curve: "Surface curvature",
    flat: "Linear",
    round: "Cylindrical",
    upload: "Choose a local design image",
    reset: "Reset example",
    preview: "Flat artwork",
    view: "Live curved preview",
    drag: "Drag horizontally or use the controls",
    error: "Choose a PNG, JPEG or WebP image under 10 MB.",
    privacy: "Your image stays in this browser. Concept illustration only.",
  },
  ar: {
    tag: "مختبر الأسطح · تصور توضيحي",
    title: "تصميم يتجاوز السطح المستوي.",
    desc: "تلتف الصورة المسطحة على السطح عبر إحداثيات أسطوانية فعلية.",
    rotation: "زاوية الدوران",
    curve: "انحناء السطح",
    flat: "خطي",
    round: "أسطواني",
    upload: "اختر صورة محلية",
    reset: "استعادة المثال",
    preview: "التصميم المسطح",
    view: "معاينة السطح مباشرة",
    drag: "اسحب أفقيًا أو استخدم عناصر التحكم",
    error: "اختر صورة PNG أو JPEG أو WebP بحجم أقل من 10 ميغابايت.",
    privacy: "تبقى الصورة في هذا المتصفح. عرض تصوري فقط.",
  },
};

export default function WrapStudy({ locale: preferred = "zh-CN" }: { locale?: WrapLocale } = {}) {
  const section = React.useRef<HTMLElement>(null),
    host = React.useRef<HTMLDivElement>(null),
    flat = React.useRef<HTMLCanvasElement>(null);
  const latest = React.useRef<WrapState>(defaultWrap);
  const notify = React.useRef<(changed?: boolean) => void>(() => {});
  const uploadGeneration = React.useRef(0);
  const drag = React.useRef<{ id: number; x: number } | null>(null);
  const [state, setState] = React.useState(defaultWrap);
  const [error, setError] = React.useState(false);
  const [locale, setLocale] = React.useState<WrapLocale>(preferred);
  const text = words[locale];
  React.useEffect(() => {
    const v = document.documentElement.lang;
    if (v === "zh-CN" || v === "zh-TW" || v === "en" || v === "ar") setLocale(v);
  }, []);
  React.useEffect(() => {
    const root = section.current,
      target = host.current,
      texture = flat.current;
    if (!root || !target || !texture) return;
    drawWrapDesign(texture);
    const abort = new AbortController();
    let renderer: WrapRenderer | undefined, canvas: HTMLCanvasElement | undefined;
    let frame = 0,
      visible = false,
      initialized = false,
      textureChanged = false;
    function size(node: HTMLCanvasElement) {
      const box = target!.getBoundingClientRect(),
        ratio = Math.min(devicePixelRatio || 1, 1.7, 1300 / Math.max(1, box.width, box.height));
      const w = Math.max(1, Math.round(box.width * ratio)),
        h = Math.max(1, Math.round(box.height * ratio));
      if (node.width !== w) node.width = w;
      if (node.height !== h) node.height = h;
    }
    function makeCanvas() {
      const node = document.createElement("canvas");
      node.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
      node.setAttribute("aria-hidden", "true");
      size(node);
      return node;
    }
    function install(next: WrapRenderer, node: HTMLCanvasElement, backend: string) {
      try {
        size(node);
        next.updateTexture(texture!);
        next.draw(latest.current);
        renderer?.dispose();
        canvas?.remove();
        renderer = next;
        canvas = node;
        target!.append(node);
        root!.dataset.wrapRenderer = backend;
        textureChanged = false;
      } catch {
        next.dispose();
        if (backend === "webgpu") fallback();
      }
    }
    function fallback() {
      if (abort.signal.aborted) return;
      const node = makeCanvas(),
        next = createWrapFallback(node, texture!);
      if (next) install(next, node, "canvas2d");
      else root!.dataset.wrapRenderer = "static";
    }
    function draw() {
      frame = 0;
      if (!visible || !renderer || !canvas) return;
      try {
        size(canvas);
        if (textureChanged) {
          renderer.updateTexture(texture!);
          textureChanged = false;
        }
        renderer.draw(latest.current);
      } catch {
        if (root!.dataset.wrapRenderer === "webgpu") fallback();
      }
    }
    function schedule(changed = false) {
      textureChanged ||= changed;
      if (visible && !frame) frame = requestAnimationFrame(draw);
    }
    notify.current = (changed = false) => schedule(changed);
    function show() {
      visible = true;
      if (initialized) {
        schedule();
        return;
      }
      initialized = true;
      fallback();
      if (!navigator.gpu) return;
      const nextCanvas = makeCanvas();
      void createWrapGpu(nextCanvas, texture!, abort.signal, fallback)
        .then((next) => {
          if (!next) return;
          if (abort.signal.aborted) next.dispose();
          else install(next, nextCanvas, "webgpu");
        })
        .catch((error) => {
          console.warn("Curve study WebGPU unavailable; using Canvas 2D", error);
        });
    }
    const resize = new ResizeObserver(() => schedule());
    resize.observe(target);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(
            ([entry]) => {
              if (entry.isIntersecting) show();
              else {
                visible = false;
                cancelAnimationFrame(frame);
                frame = 0;
              }
            },
            { rootMargin: "250px" },
          );
    if (observer) observer.observe(root);
    else show();
    return () => {
      abort.abort();
      uploadGeneration.current++;
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer?.disconnect();
      renderer?.dispose();
      canvas?.remove();
      notify.current = () => {};
    };
  }, []);
  function adjust(next: Partial<WrapState>) {
    latest.current = { ...latest.current, ...next };
    setState(latest.current);
    notify.current();
  }
  function down(ev: React.PointerEvent<HTMLDivElement>) {
    drag.current = { id: ev.pointerId, x: ev.clientX };
    if (ev.pointerType === "mouse") ev.currentTarget.setPointerCapture(ev.pointerId);
  }
  function move(ev: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== ev.pointerId) return;
    if (ev.pointerType === "mouse" && ev.buttons === 0) {
      drag.current = null;
      return;
    }
    const dx = ev.clientX - d.x;
    d.x = ev.clientX;
    const angle = ((latest.current.rotation + dx * 0.75 + 540) % 360) - 180;
    adjust({ rotation: angle });
  }
  async function upload(file: File | undefined) {
    const generation = ++uploadGeneration.current;
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
      setError(true);
      return;
    }
    // Decode the actual local file without relaxing the dynamic page's CSP.
    // A data URL fallback also works in the opaque preview iframe.
    let bitmap: ImageBitmap | undefined;
    try {
      let image: HTMLImageElement | ImageBitmap;
      if (typeof createImageBitmap === "function") {
        try {
          bitmap = await createImageBitmap(file);
        } catch {
          /* use FileReader below */
        }
      }
      if (bitmap) image = bitmap;
      else {
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        const decoded = new Image();
        decoded.src = url;
        await decoded.decode();
        image = decoded;
      }
      if (generation !== uploadGeneration.current || !flat.current) return;
      if (!drawWrapDesign(flat.current, image)) throw Error("Canvas unavailable");
      setError(false);
      notify.current(true);
    } catch {
      if (generation === uploadGeneration.current) setError(true);
    } finally {
      bitmap?.close();
    }
  }
  function reset() {
    uploadGeneration.current++;
    if (flat.current) drawWrapDesign(flat.current);
    latest.current = defaultWrap;
    setState(defaultWrap);
    setError(false);
    notify.current(true);
  }
  return (
    <section
      id="surface-wrap"
      ref={section}
      data-wrap-study=""
      className="bg-[#101820] text-[#eaf2f5] overflow-hidden px-6 py-14 sm:px-12 lg:py-20"
      dir={locale === "ar" ? "rtl" : undefined}
      style={{ scrollMarginTop: "88px" }}
    >
      <div className="mx-auto max-w-[1200px]">
        <p className="text-xs tracking-[0.16em] text-[#8ebebb]">{text.tag}</p>
        <h2
          className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl"
          style={{ textWrap: "balance" }}
        >
          {text.title}
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#b7c6c8]">{text.desc}</p>
        <div className="mt-9 grid items-center gap-9 lg:grid-cols-[1fr_1.1fr]">
          <div className="min-w-0">
            <p className="mb-2 text-sm text-[#aebfc0]">{text.preview}</p>
            <canvas
              ref={flat}
              width={textureWidth}
              height={textureHeight}
              className="block aspect-[2/1] w-full rounded-2xl border border-[#466061]"
              aria-label={text.preview}
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <label
                className="relative cursor-pointer rounded-lg border px-4 py-2 text-sm"
                style={{ color: "#eaf2f5", borderColor: "#547774", background: "#213837" }}
              >
                {text.upload}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(ev) => {
                    const file = ev.currentTarget.files?.[0];
                    ev.currentTarget.value = "";
                    void upload(file);
                  }}
                />
              </label>
              <button
                type="button"
                className="cursor-pointer rounded-lg border px-3 py-2 text-sm"
                style={{ color: "#eaf2f5", borderColor: "#506366", background: "#263235" }}
                onClick={reset}
              >
                {text.reset}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-[#ffbdb7]">
                {text.error}
              </p>
            )}
            <label className="mt-6 block text-sm text-[#c9d6d7]">
              {text.rotation}{" "}
              <strong style={{ float: "inline-end" }}>{Math.round(state.rotation)}°</strong>
              <input
                className="mt-3 w-full"
                style={{ accentColor: "#90c9bf" }}
                type="range"
                min="-180"
                max="180"
                step="1"
                value={Math.round(state.rotation)}
                onChange={(ev) => adjust({ rotation: Number(ev.target.value) })}
              />
            </label>
            <label className="mt-5 block text-sm text-[#c9d6d7]">
              {text.curve}{" "}
              <strong style={{ float: "inline-end" }}>{Math.round(state.curvature * 100)}%</strong>
              <input
                className="mt-3 w-full"
                style={{ accentColor: "#90c9bf" }}
                type="range"
                min="0"
                max="100"
                step="1"
                value={Math.round(state.curvature * 100)}
                onChange={(ev) => adjust({ curvature: Number(ev.target.value) / 100 })}
              />
            </label>
            <div className="flex justify-between text-xs text-[#8ea3a9]">
              <span>{text.flat}</span>
              <span>{text.round}</span>
            </div>
            <p className="mt-5 text-xs leading-relaxed text-[#8ea3a9]">{text.privacy}</p>
          </div>
          <div className="min-w-0">
            <div
              ref={host}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
              className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-[#354b52]"
              style={{
                background: "radial-gradient(ellipse at center,#273c42,#111820)",
                touchAction: "pan-y",
                cursor: "grab",
              }}
              role="group"
              aria-label={text.view}
            >
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "29%",
                  right: "29%",
                  top: "20%",
                  bottom: "20%",
                  borderRadius: "18px",
                  background: "linear-gradient(90deg,#4b686c,#c2ded8 30%,#4c8883 62%,#243939)",
                  boxShadow: "0 20px 35px #0009",
                }}
              />
            </div>
            <p className="mt-3 text-center text-xs text-[#a5bbbd]">{text.drag}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
