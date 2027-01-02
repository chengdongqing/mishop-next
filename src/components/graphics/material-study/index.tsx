"use client";

import * as React from "react";
import {
  finishes,
  initialLight,
  pointerLight,
  stepLight,
  type Finish,
  type Light,
  type MaterialRenderer,
} from "./surface";
import { createMaterialGpu } from "./gpu";
import { createMaterialFallback } from "./fallback";

type MaterialLocale = "zh-CN" | "zh-TW" | "en" | "ar";
const copy = {
  "zh-CN": {
    tag: "材质实验 · 概念展示",
    title: "光，赋予材质新的层次。",
    description: "细密纹理由算法实时生成，移动光源，观察拉丝金属与镭射表面的反射变化。",
    hint: "移动鼠标或触碰表面 · 键盘方向键调整光源",
    light: "光源位置",
    reset: "重置光源",
    sample: "材质互动预览",
    names: ["拉丝银", "深钛灰", "镭射光泽"],
    notes: ["细密单向纹理与宽柔反射", "深色基底与克制金属高光", "随光源角度变化的干涉色"],
    disclaimer: "程序化材质概念演示，不代表实际商品材质或颜色。",
  },
  "zh-TW": {
    tag: "材質實驗 · 概念展示",
    title: "光，賦予材質新的層次。",
    description: "細密紋理由演算法即時生成，移動光源，觀察拉絲金屬與雷射表面的反射變化。",
    hint: "移動滑鼠或觸碰表面 · 鍵盤方向鍵調整光源",
    light: "光源位置",
    reset: "重設光源",
    sample: "材質互動預覽",
    names: ["拉絲銀", "深鈦灰", "雷射光澤"],
    notes: ["細密單向紋理與寬柔反射", "深色基底與克制金屬高光", "隨光源角度變化的干涉色"],
    disclaimer: "程序化材質概念展示，不代表實際商品材質或顏色。",
  },
  en: {
    tag: "MATERIAL LAB · CONCEPT STUDY",
    title: "Light reveals a new dimension.",
    description:
      "Fine textures generated in real time. Move the light to explore brushed metals and iridescent reflections.",
    hint: "Move or touch the surface · Arrow keys adjust the light",
    light: "Light position",
    reset: "Reset light",
    sample: "Interactive material preview",
    names: ["Brushed silver", "Deep titanium", "Iridescent"],
    notes: [
      "Fine directional grain and broad reflections",
      "Dark base with controlled metallic highlights",
      "Interference colors shift with the light",
    ],
    disclaimer: "Procedural material study, not a representation of actual product finishes.",
  },
  ar: {
    tag: "مختبر المواد · تصور توضيحي",
    title: "يكشف الضوء بُعدًا جديدًا.",
    description:
      "تُنشأ الأنسجة الدقيقة لحظيًا. حرّك الضوء لاستكشاف انعكاسات المعدن المصقول والألوان المتقزحة.",
    hint: "حرّك المؤشر أو المس السطح · استخدم مفاتيح الأسهم لضبط الضوء",
    light: "موضع الضوء",
    reset: "إعادة ضبط الضوء",
    sample: "معاينة تفاعلية للمواد",
    names: ["فضي مصقول", "تيتانيوم داكن", "متقزح"],
    notes: [
      "نسيج اتجاهي دقيق وانعكاسات ناعمة",
      "سطح داكن ولمعان معدني متوازن",
      "ألوان تتغير مع اتجاه الضوء",
    ],
    disclaimer: "عرض تصوري للمواد، ولا يمثل تشطيبات المنتج الفعلية.",
  },
};

export default function MaterialStudy({
  locale: preferred = "zh-CN",
}: { locale?: MaterialLocale } = {}) {
  const section = React.useRef<HTMLElement>(null);
  const host = React.useRef<HTMLDivElement>(null);
  const mode = React.useRef<Finish>("brushed");
  const light = React.useRef<Light>(initialLight);
  const scheduleRef = React.useRef<() => void>(() => {});
  const [finish, setFinish] = React.useState<Finish>("brushed");
  const [locale, setLocale] = React.useState<MaterialLocale>(preferred);
  const text = copy[locale];
  const selected = finishes.indexOf(finish);
  React.useEffect(() => {
    const lang = document.documentElement.lang;
    if (lang === "zh-CN" || lang === "zh-TW" || lang === "en" || lang === "ar") setLocale(lang);
  }, []);
  React.useEffect(() => {
    const root = section.current,
      target = host.current;
    if (!root || !target) return;
    const abort = new AbortController();
    let renderer: MaterialRenderer | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let frame = 0,
      visible = false,
      initialized = false;
    function size(node: HTMLCanvasElement) {
      const box = target!.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2, 1600 / Math.max(1, box.width, box.height));
      const w = Math.max(1, Math.round(box.width * dpr)),
        h = Math.max(1, Math.round(box.height * dpr));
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
    function install(next: MaterialRenderer, node: HTMLCanvasElement, backend: string) {
      try {
        size(node);
        next.draw(mode.current, light.current);
        renderer?.dispose();
        canvas?.remove();
        renderer = next;
        canvas = node;
        target!.append(node);
        root!.dataset.materialRenderer = backend;
      } catch {
        next.dispose();
        if (backend === "webgpu") fallback();
      }
    }
    function fallback() {
      if (abort.signal.aborted) return;
      const node = makeCanvas();
      const next = createMaterialFallback(node);
      if (next) install(next, node, "canvas2d");
      else root!.dataset.materialRenderer = "static";
    }
    function draw() {
      frame = 0;
      if (!visible || !renderer || !canvas) return;
      try {
        size(canvas);
        renderer.draw(mode.current, light.current);
      } catch {
        if (root!.dataset.materialRenderer === "webgpu") fallback();
      }
    }
    function schedule() {
      if (visible && !frame) frame = requestAnimationFrame(draw);
    }
    scheduleRef.current = schedule;
    const resize = new ResizeObserver(schedule);
    resize.observe(target);
    function show() {
      visible = true;
      if (initialized) return schedule();
      initialized = true;
      fallback();
      if (!navigator.gpu) return;
      const nextCanvas = makeCanvas();
      void createMaterialGpu(nextCanvas, abort.signal, fallback)
        .then((next) => {
          if (!next) return;
          if (abort.signal.aborted) next.dispose();
          else install(next, nextCanvas, "webgpu");
        })
        .catch(() => {
          /* Canvas 2D remains available. */
        });
    }
    const intersection =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(
            ([entry]) => {
              if (entry.isIntersecting) show();
              else {
                visible = false;
                if (frame) cancelAnimationFrame(frame);
                frame = 0;
              }
            },
            { rootMargin: "250px" },
          );
    if (intersection) intersection.observe(root);
    else show();
    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      scheduleRef.current = () => {};
      resize.disconnect();
      intersection?.disconnect();
      renderer?.dispose();
      canvas?.remove();
    };
  }, []);
  function change(f: Finish) {
    mode.current = f;
    setFinish(f);
    scheduleRef.current();
  }
  function move(ev: React.PointerEvent<HTMLDivElement>) {
    if (ev.pointerType !== "mouse" && ev.buttons === 0 && ev.type !== "pointerdown") return;
    const box = ev.currentTarget.getBoundingClientRect();
    light.current = pointerLight(
      ev.clientX - box.left,
      ev.clientY - box.top,
      box.width,
      box.height,
    );
    scheduleRef.current();
  }
  function key(ev: React.KeyboardEvent<HTMLDivElement>) {
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-0.12, 0],
      ArrowRight: [0.12, 0],
      ArrowUp: [0, -0.12],
      ArrowDown: [0, 0.12],
    };
    const offset = offsets[ev.key];
    if (!offset) return;
    ev.preventDefault();
    light.current = stepLight(light.current, ...offset);
    scheduleRef.current();
  }
  const swatch = ["#b1bdce", "#535b66", "linear-gradient(135deg,#81bfd4,#d9b9e4,#e4e7af)"];
  return (
    <section
      id="materials"
      ref={section}
      data-material-study=""
      data-material-finish={finish}
      className="relative overflow-hidden bg-[#0b111b] text-[#edf4fa] px-6 py-16 sm:px-12 lg:py-24"
      dir={locale === "ar" ? "rtl" : undefined}
      style={{ scrollMarginTop: "88px" }}
    >
      <div className="mx-auto grid max-w-[1240px] items-center gap-10 lg:grid-cols-[0.78fr_1.22fr]">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.16em] text-[#9eafc4]">{text.tag}</p>
          <h2
            className="mt-5 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl"
            style={{ textWrap: "balance" }}
          >
            {text.title}
          </h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-[#b5c2d1]">
            {text.description}
          </p>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label={text.sample}>
            {finishes.map((f, i) => (
              <button
                key={f}
                type="button"
                aria-pressed={finish === f}
                onClick={() => change(f)}
                className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#b4d8ff]"
                style={{
                  color: "#edf4fa",
                  borderColor: finish === f ? "#d0deef" : "#394454",
                  background: finish === f ? "#293747" : "#111b29",
                }}
              >
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full"
                  style={{ background: swatch[i] }}
                />
                {text.names[i]}
              </button>
            ))}
          </div>
          <p className="mt-4 min-h-12 text-sm leading-relaxed text-[#a4b5c9]">
            {text.notes[selected]}
          </p>
          <p className="mt-5 max-w-md text-xs leading-relaxed text-[#8090a6]">{text.disclaimer}</p>
        </div>
        <div className="min-w-0">
          <div
            ref={host}
            role="group"
            aria-label={text.light}
            tabIndex={0}
            onKeyDown={key}
            onPointerMove={move}
            onPointerDown={move}
            className="relative aspect-[5/4] w-full overflow-hidden rounded-3xl border border-[#324154] bg-[#101a27] focus-visible:outline-2 focus-visible:outline-[#b4d8ff]"
            style={{ touchAction: "pan-y", cursor: "crosshair" }}
          >
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "15%",
                right: "15%",
                top: "17%",
                bottom: "17%",
                borderRadius: "9%",
                background:
                  "repeating-linear-gradient(0deg,#ffffff12 0px,#00000014 1px,transparent 2px),linear-gradient(130deg,#66788a,#d3e1ed,#7d90a6)",
                boxShadow: "0 22px 50px #0009",
              }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#a4b5c9]">
            <span>{text.hint}</span>
            <button
              className="cursor-pointer rounded-lg border border-[#46566a] px-3 py-2 hover:bg-[#293747]"
              style={{ color: "#edf4fa", background: "#1e2b3b" }}
              type="button"
              onClick={() => {
                light.current = initialLight;
                scheduleRef.current();
              }}
            >
              {text.reset}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
