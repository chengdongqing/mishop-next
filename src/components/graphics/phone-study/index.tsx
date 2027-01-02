"use client";
import { useEffect, useRef } from "react";
import { focusPoint, handset, pose, scrollPosition, type Pose } from "./scene";
import { createProjection } from "./fallback";
import styles from "./study.module.css";
import type { Locale } from "@/types/common";
const text = {
  "zh-CN": [
    "手机结构 · 概念示意",
    "层层展开",
    "非实机内部结构",
    "完整机身",
    "影像与后盖",
    "感应线圈",
    "电路与电池",
    "金属中框",
    "显示背板",
    "重新合拢",
    "模型不可用，以下为概念分层",
  ],
  "zh-TW": [
    "手機結構 · 概念示意",
    "層層展開",
    "非實機內部結構",
    "完整機身",
    "影像與背蓋",
    "感應線圈",
    "電路與電池",
    "金屬中框",
    "顯示背板",
    "重新合攏",
    "模型無法使用，以下為概念分層",
  ],
  en: [
    "Phone design · Concept study",
    "Layer by layer",
    "Illustration only. Actual construction differs.",
    "Assembled",
    "Camera & shell",
    "Induction coil",
    "Board & battery",
    "Metal frame",
    "Display backplate",
    "Reassembled",
    "Model unavailable. Concept layers",
  ],
  ar: [
    "تصميم الهاتف · تصور توضيحي",
    "طبقة تلو الأخرى",
    "رسم توضيحي لا يمثل البنية الفعلية",
    "الهاتف الكامل",
    "الكاميرا والغطاء",
    "ملف الحث",
    "اللوحة والبطارية",
    "الإطار المعدني",
    "ظهر الشاشة",
    "إعادة التجميع",
    "النموذج غير متاح. طبقات توضيحية",
  ],
};
type Renderer = { draw: (view: Pose) => void; dispose?: () => void };
export default function PhoneStudy({ locale }: { locale: Locale }) {
  const root = useRef<HTMLElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const number = useRef<HTMLElement>(null);
  const words = text[locale];
  useEffect(() => {
    const section = root.current!,
      host = art.current!,
      name = label.current!,
      counter = number.current!;
    const header = document.querySelector<HTMLElement>("[data-shop-product-header]");
    // Storefront pages can have a desktop layout viewport on phones. Native
    // sticky positioning is relative to that viewport, not the visible pane.
    const pane = window.visualViewport;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const abort = new AbortController();
    const parts = handset();
    let canvas = document.createElement("canvas"),
      renderer: Renderer | undefined;
    let frame = 0,
      visible = false,
      offset = 0,
      last = -1,
      stage = -1;
    function failed() {
      renderer?.dispose?.();
      renderer = undefined;
      section.dataset.renderer = "failed";
      section.dataset.motion = "off";
      counter.textContent = "";
      name.textContent = words[10] + " · " + words.slice(4, 9).join(" / ");
    }
    function draw() {
      frame = 0;
      if (!visible || !renderer) return;
      const box = section.getBoundingClientRect();
      const progress = motion.matches
        ? 0.55
        : scrollPosition(
            box.top - (pane?.offsetTop ?? 0),
            offset,
            box.height - section.firstElementChild!.clientHeight,
          );
      if (last === progress) return;
      last = progress;
      const view = pose(progress);
      try {
        renderer.draw(view);
      } catch {
        if (section.dataset.renderer === "webgpu") {
          fallback();
          return;
        }
        failed();
        renderer = undefined;
        return;
      }
      const pin = focusPoint(view, canvas.width, canvas.height);
      if (pin) {
        host.style.setProperty("--pin-x", (pin[0] / canvas.width) * 100 + "%");
        host.style.setProperty("--pin-y", (pin[1] / canvas.height) * 100 + "%");
      }
      host.style.setProperty("--pin-opacity", motion.matches ? "0" : String(view.focus));
      if (motion.matches) {
        counter.textContent = "";
        name.textContent = words.slice(4, 9).join(" · ");
      } else if (stage !== view.stage) {
        stage = view.stage;
        name.textContent = words[stage + 3];
        counter.textContent = String(stage + 1).padStart(2, "0") + " / 07";
      }
      section.style.setProperty("--progress", String(progress));
      section.style.setProperty("--shadow", String(1 - view.spread * 0.34));
    }
    function schedule() {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    }
    function pan() {
      section.style.setProperty("--pan-y", (pane?.offsetTop ?? 0) + "px");
      section.style.setProperty("--pan-x", (pane?.offsetLeft ?? 0) + "px");
      schedule();
    }
    function resize() {
      if (pane) {
        section.style.setProperty("--visible-width", pane.width + "px");
        section.style.setProperty("--visible-height", pane.height + "px");
        pan();
      }
      offset = header?.offsetHeight ?? 0;
      section.style.setProperty("--offset", offset + "px");
      const ratio = Math.min(
        devicePixelRatio || 1.0,
        2,
        1800 / Math.max(host.clientWidth, host.clientHeight),
      );
      const w = Math.max(1, Math.round(host.clientWidth * ratio)),
        h = Math.max(1, Math.round(host.clientHeight * ratio));
      if (w !== canvas.width) canvas.width = w;
      if (h !== canvas.height) canvas.height = h;
      last = -1;
      schedule();
    }
    function mount(next: Renderer, target: HTMLCanvasElement, backend: string) {
      renderer?.dispose?.();
      renderer = next;
      canvas = target;
      const retry = section.dataset.renderer === "failed";
      section.dataset.renderer = backend;
      if (retry) mode();
      host.replaceChildren(canvas);
      resize();
      if (frame) cancelAnimationFrame(frame);
      draw();
    }
    function fallback() {
      if (abort.signal.aborted) return;
      const target = document.createElement("canvas");
      try {
        mount(createProjection(target, parts), target, "canvas2d");
      } catch {
        failed();
      }
    }
    function mode() {
      stage = -1;
      section.dataset.motion =
        !motion.matches && section.dataset.renderer !== "failed" ? "on" : "off";
      resize();
    }
    mode();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    if (header) observer.observe(header);
    let initialized = false;
    const visibility = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) return;
        last = -1;
        schedule();
        if (initialized) return;
        initialized = true;
        fallback();
        if (navigator.gpu && !motion.matches) {
          const target = document.createElement("canvas");
          void import("./gpu")
            .then(({ createGPU }) => createGPU(target, parts, abort.signal, fallback))
            .then((gpu) => {
              if (!gpu) return;
              if (abort.signal.aborted) gpu.dispose();
              else mount(gpu, target, "webgpu");
            })
            .catch(() => {
              /* Keep the already painted projection. */
            });
        }
      },
      { rootMargin: "500px" },
    );
    visibility.observe(section);
    pane?.addEventListener("scroll", pan, { passive: true });
    pane?.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    motion.addEventListener("change", mode);
    return () => {
      abort.abort();
      observer.disconnect();
      visibility.disconnect();
      cancelAnimationFrame(frame);
      renderer?.dispose?.();
      host.replaceChildren();
      pane?.removeEventListener("scroll", pan);
      pane?.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      motion.removeEventListener("change", mode);
    };
  }, [words]);
  return (
    <section id="inside" ref={root} className={styles.story} aria-label={words[0]}>
      <div className={styles.stage}>
        <div ref={art} aria-hidden="true" className={styles.art} />
        <div className={styles.copy}>
          <small>{words[0]}</small>
          <h2>{words[1]}</h2>
          <div className={styles.label} aria-hidden="true">
            <b dir="ltr" ref={number} />
            <span ref={label}>{words[3]}</span>
          </div>
          <span className="sr-only">{words.slice(4, 9).join(" · ")}</span>
        </div>
        <div className={styles.foot}>
          <span>{words[2]}</span>
          <div className={styles.rail}>
            <i />
          </div>
        </div>
      </div>
    </section>
  );
}
