"use client";
import * as React from "react";
import {
  defaultVehicle,
  vehiclePaints,
  vehicleSeats,
  vehicleWheels,
  vehicleColor,
  type VehicleView,
  type VehicleRenderer,
} from "./scene";
import { createVehicleGpu } from "./gpu";
import { createVehicleFallback } from "./fallback";

type VehicleLocale = "zh-CN" | "zh-TW" | "en" | "ar";
const text = {
  "zh-CN": {
    tag: "3D 选配 · 原创概念车",
    title: "你的风格，由你定义。",
    desc: "实时旋转概念跑车，选择车漆、轮毂和座椅，打开车门探索座舱。",
    paint: "车身颜色",
    paints: ["熔岩橙", "森林绿", "机械银", "深海蓝"],
    wheel: "轮毂造型",
    wheels: ["五辐运动", "十辐刀锋"],
    seat: "座椅配色",
    seats: ["暖沙棕", "曜石黑", "赛车红"],
    doors: "车门",
    doorLeft: "左车门",
    doorRight: "右车门",
    reset: "重置视角",
    resetAll: "恢复默认选配",
    drag: "拖动旋转 · 方向键亦可控制视角",
    view: "概念车 3D 互动预览",
    disclaimer: "原创程序化概念模型，仅作选配交互演示，不代表任何实际车型、尺寸或产品规格。",
  },
  "zh-TW": {
    tag: "3D 選配 · 原創概念車",
    title: "你的風格，由你定義。",
    desc: "即時旋轉概念跑車，選擇車漆、輪圈與座椅，打開車門探索座艙。",
    paint: "車身顏色",
    paints: ["熔岩橙", "森林綠", "機械銀", "深海藍"],
    wheel: "輪圈造型",
    wheels: ["五輻運動", "十輻刀鋒"],
    seat: "座椅配色",
    seats: ["暖沙棕", "曜石黑", "賽車紅"],
    doors: "車門",
    doorLeft: "左車門",
    doorRight: "右車門",
    reset: "重設視角",
    resetAll: "恢復預設選配",
    drag: "拖動旋轉 · 方向鍵亦可控制視角",
    view: "概念車 3D 互動預覽",
    disclaimer: "原創程序化概念模型，僅供選配互動展示，不代表任何實際車型、尺寸或商品規格。",
  },
  en: {
    tag: "3D CONFIGURATOR · ORIGINAL CONCEPT",
    title: "Make it yours.",
    desc: "Orbit the concept roadster. Explore paint, wheels, cabin colors and open the doors in real time.",
    paint: "Paint",
    paints: ["Lava copper", "Forest green", "Machined silver", "Atlantic blue"],
    wheel: "Wheel design",
    wheels: ["Five-spoke sport", "Ten-spoke blade"],
    seat: "Interior",
    seats: ["Warm sand", "Obsidian", "Racing red"],
    doors: "Doors",
    doorLeft: "Left door",
    doorRight: "Right door",
    reset: "Reset view",
    resetAll: "Reset configuration",
    drag: "Drag to orbit · Arrow keys also control the view",
    view: "Interactive 3D concept roadster",
    disclaimer:
      "Original procedural concept model; not a representation of any actual vehicle, dimensions or specifications.",
  },
  ar: {
    tag: "تكوين ثلاثي الأبعاد · تصور أصلي",
    title: "اصنع أسلوبك الخاص.",
    desc: "أدر المركبة التصورية واختر الطلاء والعجلات والمقاعد وافتح الأبواب لحظيًا.",
    paint: "الطلاء",
    paints: ["نحاسي", "أخضر", "فضي", "أزرق"],
    wheel: "تصميم العجلات",
    wheels: ["خمس أذرع", "عشر شفرات"],
    seat: "المقصورة",
    seats: ["رملي", "أسود", "أحمر"],
    doors: "الأبواب",
    doorLeft: "الباب الأيسر",
    doorRight: "الباب الأيمن",
    reset: "إعادة العرض",
    resetAll: "إعادة التكوين",
    drag: "اسحب للتدوير · أو استخدم الأسهم",
    view: "معاينة ثلاثية الأبعاد للمركبة",
    disclaimer: "نموذج تصوري أصلي، ولا يمثل أي مركبة أو مواصفات فعلية.",
  },
};
export default function VehicleStudy({
  locale: preferred = "zh-CN",
}: { locale?: VehicleLocale } = {}) {
  const section = React.useRef<HTMLElement>(null),
    host = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef<VehicleView>(defaultVehicle);
  const request = React.useRef<() => void>(() => {});
  const motion = React.useRef({ left: 0, right: 0 });
  const drag = React.useRef<{ id: number; x: number; y: number } | null>(null);
  const [config, setConfig] = React.useState(defaultVehicle);
  const [locale, setLocale] = React.useState<VehicleLocale>(preferred);
  const words = text[locale];
  React.useEffect(() => {
    const lang = document.documentElement.lang;
    if (lang === "zh-CN" || lang === "zh-TW" || lang === "en" || lang === "ar") setLocale(lang);
  }, []);
  React.useEffect(() => {
    const root = section.current,
      target = host.current;
    if (!root || !target) return;
    const controller = new AbortController(),
      reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: VehicleRenderer | undefined,
      canvas: HTMLCanvasElement | undefined,
      frame = 0,
      visible = false,
      initialized = false,
      last = 0;
    function size(node: HTMLCanvasElement) {
      const box = target!.getBoundingClientRect(),
        ratio = Math.min(devicePixelRatio || 1, 1.8, 1600 / Math.max(1, box.width, box.height));
      const w = Math.max(1, Math.round(box.width * ratio)),
        h = Math.max(1, Math.round(box.height * ratio));
      if (node.width !== w) node.width = w;
      if (node.height !== h) node.height = h;
    }
    function makeCanvas() {
      const c = document.createElement("canvas");
      c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      c.setAttribute("aria-hidden", "true");
      size(c);
      return c;
    }
    function pose() {
      return { ...latest.current, leftDoor: motion.current.left, rightDoor: motion.current.right };
    }
    function install(next: VehicleRenderer, c: HTMLCanvasElement, backend: string) {
      try {
        size(c);
        next.draw(pose());
        renderer?.dispose();
        canvas?.remove();
        renderer = next;
        canvas = c;
        target!.append(c);
        root!.dataset.vehicleRenderer = backend;
      } catch {
        next.dispose();
        if (backend === "webgpu") fallback();
      }
    }
    function fallback() {
      if (controller.signal.aborted) return;
      const c = makeCanvas(),
        next = createVehicleFallback(c);
      if (next) install(next, c, "canvas2d");
      else root!.dataset.vehicleRenderer = "static";
    }
    function draw(now: number) {
      frame = 0;
      if (!renderer || !canvas || !visible) return;
      const dt = last ? Math.min(80, now - last) : 16.7;
      last = now;
      const speed = reduced.matches ? 1 : 1 - Math.exp(-dt / 100);
      function step(current: number, goal: number) {
        const next = current + (goal - current) * speed;
        return Math.abs(next - goal) < 0.008 ? goal : next;
      }
      motion.current.left = step(motion.current.left, latest.current.leftDoor);
      motion.current.right = step(motion.current.right, latest.current.rightDoor);
      try {
        size(canvas);
        renderer.draw(pose());
      } catch {
        if (root!.dataset.vehicleRenderer === "webgpu") fallback();
      }
      if (
        motion.current.left !== latest.current.leftDoor ||
        motion.current.right !== latest.current.rightDoor
      )
        schedule();
      else last = 0;
    }
    function schedule() {
      if (visible && !frame) frame = requestAnimationFrame(draw);
    }
    request.current = schedule;
    function show() {
      visible = true;
      if (initialized) {
        schedule();
        return;
      }
      initialized = true;
      fallback();
      if (!navigator.gpu) return;
      const c = makeCanvas();
      void createVehicleGpu(c, controller.signal, fallback)
        .then((next) => {
          if (!next) return;
          if (controller.signal.aborted) next.dispose();
          else install(next, c, "webgpu");
        })
        .catch((error) => {
          console.warn("Vehicle WebGPU unavailable; using Canvas 2D", error);
        });
    }
    const resize = new ResizeObserver(schedule);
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
                last = 0;
              }
            },
            { rootMargin: "250px" },
          );
    if (observer) observer.observe(root);
    else show();
    reduced.addEventListener("change", schedule);
    return () => {
      controller.abort();
      request.current = () => {};
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer?.disconnect();
      reduced.removeEventListener("change", schedule);
      renderer?.dispose();
      canvas?.remove();
    };
  }, []);
  function change(next: Partial<VehicleView>) {
    latest.current = { ...latest.current, ...next };
    setConfig(latest.current);
    request.current();
  }
  function orbit(dx: number, dy: number) {
    latest.current = {
      ...latest.current,
      yaw: latest.current.yaw + dx,
      pitch: Math.max(0.1, Math.min(0.83, latest.current.pitch + dy)),
    };
    request.current();
  }
  function down(ev: React.PointerEvent<HTMLDivElement>) {
    drag.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
    if (ev.pointerType === "mouse") ev.currentTarget.setPointerCapture(ev.pointerId);
  }
  function move(ev: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== ev.pointerId) return;
    if (ev.pointerType === "mouse" && ev.buttons === 0) {
      drag.current = null;
      return;
    }
    const dx = ev.clientX - d.x,
      dy = ev.clientY - d.y;
    d.x = ev.clientX;
    d.y = ev.clientY;
    orbit(dx * 0.012, dy * 0.008);
  }
  function key(ev: React.KeyboardEvent<HTMLDivElement>) {
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-0.16, 0],
      ArrowRight: [0.16, 0],
      ArrowUp: [0, -0.08],
      ArrowDown: [0, 0.08],
    };
    if (!delta[ev.key]) return;
    ev.preventDefault();
    orbit(...delta[ev.key]);
  }
  const swatch = (color: readonly number[]) =>
    `rgb(${color.map((v) => Math.round(v * 255)).join(",")})`;
  const pill = (active: boolean) => ({
    color: "#eaf1f8",
    borderColor: active ? "#cad8e4" : "#374657",
    background: active ? "#2b3d4c" : "#15212c",
  });
  return (
    <section
      id="vehicle-configurator"
      ref={section}
      data-vehicle-study=""
      data-vehicle-paint={config.paint}
      data-vehicle-seat={config.seat}
      data-vehicle-wheel={config.wheel}
      data-vehicle-left-door={config.leftDoor}
      data-vehicle-right-door={config.rightDoor}
      className="overflow-hidden bg-[#0c151e] text-[#edf3f7] px-6 py-14 sm:px-12 lg:py-20"
      style={{ scrollMarginTop: "88px" }}
      dir={locale === "ar" ? "rtl" : undefined}
    >
      <div className="mx-auto max-w-[1320px]">
        <p className="text-xs tracking-[0.17em] text-[#98b2c7]">{words.tag}</p>
        <h2
          className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl"
          style={{ textWrap: "balance" }}
        >
          {words.title}
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#abbccc]">{words.desc}</p>
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.5fr_0.6fr]">
          <div className="min-w-0">
            <div
              ref={host}
              role="group"
              tabIndex={0}
              aria-label={words.view}
              onKeyDown={key}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
              className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-[#314454] focus-visible:outline-2 focus-visible:outline-[#aed3ff]"
              style={{
                background: "radial-gradient(ellipse at 47% 37%,#354b5d,#162635 60%,#101a24)",
                cursor: "grab",
                touchAction: "pan-y",
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "17%",
                  right: "17%",
                  bottom: "27%",
                  height: "7%",
                  borderRadius: "50%",
                  background: "radial-gradient(ellipse,#000a,transparent 70%)",
                  filter: "blur(9px)",
                }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9db4c5]">
              <span>{words.drag}</span>
              <button
                type="button"
                style={pill(false)}
                className="cursor-pointer rounded-lg border px-3 py-2"
                onClick={() =>
                  orbit(
                    defaultVehicle.yaw - latest.current.yaw,
                    defaultVehicle.pitch - latest.current.pitch,
                  )
                }
              >
                {words.reset}
              </button>
            </div>
          </div>
          <div className="min-w-0 space-y-6">
            <div
              className="rounded-2xl border border-[#2e4150] p-4"
              style={{ background: "#111d27" }}
            >
              <h3 className="text-sm font-semibold">{words.paint}</h3>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={words.paint}>
                {vehiclePaints.map((paint, i) => (
                  <button
                    type="button"
                    key={paint}
                    aria-pressed={config.paint === paint}
                    onClick={() => change({ paint })}
                    style={pill(config.paint === paint)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs"
                  >
                    <span
                      aria-hidden="true"
                      className="size-4 rounded-full border border-[#ffffff33]"
                      style={{ background: swatch(vehicleColor({ ...config, paint }, 0)) }}
                    />
                    {words.paints[i]}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="rounded-2xl border border-[#2e4150] p-4"
              style={{ background: "#111d27" }}
            >
              <h3 className="text-sm font-semibold">{words.wheel}</h3>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={words.wheel}>
                {vehicleWheels.map((wheel, i) => (
                  <button
                    type="button"
                    key={wheel}
                    aria-pressed={config.wheel === wheel}
                    onClick={() => change({ wheel })}
                    style={pill(config.wheel === wheel)}
                    className="cursor-pointer rounded-full border px-4 py-2 text-xs"
                  >
                    {words.wheels[i]}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="rounded-2xl border border-[#2e4150] p-4"
              style={{ background: "#111d27" }}
            >
              <h3 className="text-sm font-semibold">{words.seat}</h3>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={words.seat}>
                {vehicleSeats.map((seat, i) => (
                  <button
                    type="button"
                    key={seat}
                    aria-pressed={config.seat === seat}
                    onClick={() => change({ seat })}
                    style={pill(config.seat === seat)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs"
                  >
                    <span
                      aria-hidden="true"
                      className="size-4 rounded-full border border-[#ffffff33]"
                      style={{ background: swatch(vehicleColor({ ...config, seat }, 5)) }}
                    />
                    {words.seats[i]}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="rounded-2xl border border-[#2e4150] p-4"
              style={{ background: "#111d27" }}
            >
              <h3 className="text-sm font-semibold">{words.doors}</h3>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={words.doors}>
                <button
                  type="button"
                  aria-pressed={config.leftDoor > 0}
                  onClick={() => change({ leftDoor: config.leftDoor ? 0 : 1 })}
                  style={pill(config.leftDoor > 0)}
                  className="cursor-pointer rounded-full border px-4 py-2 text-xs"
                >
                  {words.doorLeft}
                </button>
                <button
                  type="button"
                  aria-pressed={config.rightDoor > 0}
                  onClick={() => change({ rightDoor: config.rightDoor ? 0 : 1 })}
                  style={pill(config.rightDoor > 0)}
                  className="cursor-pointer rounded-full border px-4 py-2 text-xs"
                >
                  {words.doorRight}
                </button>
              </div>
            </div>
            <button
              type="button"
              style={pill(false)}
              className="w-full cursor-pointer rounded-xl border py-3 text-sm"
              onClick={() => change(defaultVehicle)}
            >
              {words.resetAll}
            </button>
          </div>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-[#8299aa]">{words.disclaimer}</p>
      </div>
    </section>
  );
}
