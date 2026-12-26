import toast from "@/components/ui/toast";
import { useKeyboardEscape } from "@/hooks/useKeyboardShortcuts";
import useSetState, { SetStateAction } from "@/hooks/useSetState";
import { downloadImage } from "@/lib/utils";
import { createShopT } from "@/i18n/shop/messages";
import { createAdminT } from "@/i18n/admin/messages";
import { localeDirection, parseLocale } from "@/i18n/locales";
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { startTransition, useLayoutEffect, useRef, useState, type SVGProps } from "react";
import { createRoot } from "react-dom/client";
const buttonClass =
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-white/85 transition-colors duration-150 enabled:hover:bg-white/12 enabled:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-30";
const previewButton = clsx(
  buttonClass,
  "absolute z-20 border border-white/10 bg-[#242424]/90 shadow-sm",
);
const switchButton = clsx(previewButton, "top-1/2 -translate-y-1/2 sm:size-11");
const iconClass = "size-5";
const separatorClass = "mx-1 h-5 w-px shrink-0 bg-white/15";

// An arc above a tilted image distinguishes rotation from undo/back arrows.
function RotateImageIcon({
  direction,
  ...props
}: SVGProps<SVGSVGElement> & { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <g transform={direction === "left" ? "translate(24 0) scale(-1 1)" : undefined}>
        <path d="M4.5 10a8.25 8.25 0 0 1 13.7-4.5L20 7.25m0-4.5v4.5h-4.5" />
        <rect x="7.75" y="11" width="8.5" height="8.5" rx="1.25" transform="rotate(15 12 15.25)" />
      </g>
    </svg>
  );
}
function RotateLeftImageIcon(props: SVGProps<SVGSVGElement>) {
  return <RotateImageIcon {...props} direction="left" />;
}
function RotateRightImageIcon(props: SVGProps<SVGSVGElement>) {
  return <RotateImageIcon {...props} direction="right" />;
}

interface ImagePreviewProps {
  urls: string[];
  index?: number;

  onClose(): void;
}

export function ImagePreview({ urls, index = 0, onClose }: ImagePreviewProps) {
  const locale = parseLocale(
    typeof document === "undefined" ? "zh-CN" : document.documentElement.lang,
  );
  const rtl = localeDirection(locale) === "rtl";
  const t = createAdminT(locale);
  const Previous = rtl ? ChevronRightIcon : ChevronLeftIcon;
  const Next = rtl ? ChevronLeftIcon : ChevronRightIcon;
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    const timer = setTimeout(() => setOpen(true));
    return () => {
      clearTimeout(timer);
      clearTimeout(closing.current);
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  function handleClose() {
    if (closing.current !== undefined) return;
    setOpen(false);
    closing.current = setTimeout(onClose, 500);
  }
  useKeyboardEscape(handleClose);
  const [current, setCurrent] = useState(index);
  const [failed, setFailed] = useState(false);
  const isFirst = current === 0,
    isLast = current === urls.length - 1;
  function change(step: number) {
    if (current + step < 0 || current + step >= urls.length) return;
    setFailed(false);
    setTransform({ scale: 1, rotate: 0 });
    setCurrent(current + step);
  }
  const [transform, setTransform] = useSetState({
    scale: 1,
    rotate: 0,
  });

  return (
    <dialog
      ref={dialog}
      aria-label={t("ops.image.title")}
      className={clsx(
        "fixed top-0 left-0 z-[100] m-0 h-full max-h-none w-full max-w-none border-0 bg-black/90 p-0 transition-all duration-500 backdrop:bg-transparent",
        open ? "opacity-100" : "opacity-0",
      )}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") change(rtl ? 1 : -1);
        if (event.key === "ArrowRight") change(rtl ? -1 : 1);
      }}
    >
      <button
        type="button"
        aria-label={t("ops.image.close")}
        title={t("ops.image.close")}
        className={clsx(previewButton, "end-4 top-4 sm:end-6 sm:top-6")}
        onClick={handleClose}
      >
        <XMarkIcon className={iconClass} aria-hidden="true" />
      </button>

      <div className="grid h-full w-full grid-rows-[minmax(0,1fr)_auto]">
        <div
          className="flex min-h-0 w-full items-center justify-center overflow-hidden px-12 py-8 sm:px-20 sm:py-10"
          aria-live="polite"
        >
          {failed || !urls[current] ? (
            <span className="text-white" role="status">
              {t("ops.image.failed")}
            </span>
          ) : (
            // eslint-disable-next-line nextjs/no-img-element
            <img
              key={current}
              className="max-h-full max-w-full object-contain transition-transform duration-200 motion-reduce:transition-none"
              onError={() => setFailed(true)}
              src={urls[current]}
              alt={t("ops.image.position", { n: current + 1, total: urls.length })}
              style={{
                transform: `scale(${transform.scale}) rotate(${transform.rotate}deg)`,
              }}
            />
          )}
        </div>

        <button
          type="button"
          aria-label={t("ops.image.previous")}
          title={t("ops.image.previous")}
          disabled={isFirst}
          className={clsx(switchButton, "start-2 sm:start-6")}
          onClick={() => change(-1)}
        >
          <Previous className={iconClass} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={t("ops.image.next")}
          title={t("ops.image.next")}
          disabled={isLast}
          className={clsx(switchButton, "end-2 sm:end-6")}
          onClick={() => change(+1)}
        >
          <Next className={iconClass} aria-hidden="true" />
        </button>

        <div className="relative z-10 flex w-full justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 sm:pb-5">
          {!failed && urls[current] && (
            <ActionBar src={urls[current]} onChange={setTransform} locale={locale} />
          )}
        </div>
      </div>
    </dialog>
  );
}

function ActionBar({
  src,
  onChange,
  locale,
}: {
  src: string;
  onChange: (patch: SetStateAction<{ scale: number; rotate: number }>) => void;
  locale: string;
}) {
  const t = createAdminT(locale);
  const shopT = createShopT(locale);
  const controls = [
    {
      label: t("ops.image.zoomOut"),
      icon: MagnifyingGlassMinusIcon,
      action: () => onChange((value) => ({ scale: Math.max(0.4, value.scale - 0.3) })),
    },
    {
      label: t("ops.image.zoomIn"),
      icon: MagnifyingGlassPlusIcon,
      action: () => onChange((value) => ({ scale: Math.min(5, value.scale + 0.3) })),
    },
    {
      label: shopT("shop.imageDownload"),
      icon: ArrowDownTrayIcon,
      action: () =>
        startTransition(async () => {
          try {
            await downloadImage(src);
          } catch {
            toast.error(shopT("shop.imageDownloadFailed"));
          }
        }),
    },
    {
      label: t("ops.image.reset"),
      icon: ArrowPathIcon,
      action: () => onChange({ scale: 1, rotate: 0 }),
    },
    {
      label: t("ops.image.rotateLeft"),
      icon: RotateLeftImageIcon,
      action: () => onChange((value) => ({ rotate: value.rotate - 90 })),
    },
    {
      label: t("ops.image.rotateRight"),
      icon: RotateRightImageIcon,
      action: () => onChange((value) => ({ rotate: value.rotate + 90 })),
    },
  ];
  return (
    <div
      role="toolbar"
      aria-label={t("ops.image.title")}
      className="flex max-w-full items-center gap-0.5 rounded-full border border-white/12 bg-[#242424]/95 p-1.5 shadow-lg backdrop-blur-sm sm:gap-1 sm:p-2"
    >
      {controls.map(({ label, icon: Icon, action }, index) => (
        <div key={label} className="flex items-center">
          {index > 0 && index % 2 === 0 && <span aria-hidden="true" className={separatorClass} />}
          <button
            type="button"
            title={label}
            aria-label={label}
            className={buttonClass}
            onClick={action}
          >
            <Icon className={iconClass} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

let dispose: (() => void) | undefined;
export default function previewImages(urls: string[], index?: number) {
  if (!urls.length) return;
  dispose?.();
  // Isolated mount: never replace another dialog mounted in #popup.
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let disposed = false;
  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (dispose === cleanup) dispose = undefined;
    root.unmount();
    host.remove();
  }
  dispose = cleanup;
  root.render(<ImagePreview urls={urls} index={index} onClose={() => queueMicrotask(cleanup)} />);
}

export function previewImage(url: string) {
  previewImages([url]);
}
