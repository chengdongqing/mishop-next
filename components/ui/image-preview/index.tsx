import { ReloadIcon, RotateLeftIcon, RotateRightIcon } from "@/components/icons";
import Space from "@/components/ui/space";
import toast from "@/components/ui/toast";
import { useKeyboardEscape } from "@/hooks/useKeyboardShortcuts";
import useSetState, { SetStateAction } from "@/hooks/useSetState";
import { downloadFileAsync } from "@/lib/utils";
import {
  ArrowDownTrayIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusCircleIcon,
  PlusCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { startTransition, useLayoutEffect, useRef, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import styles from "./styles.module.css";

interface ImagePreviewProps {
  urls: string[];
  index?: number;

  onClose(): void;
}

export function ImagePreview({ urls, index = 0, onClose }: ImagePreviewProps) {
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
      aria-label="图片预览"
      className={clsx(styles.container, open && styles.open)}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") change(-1);
        if (event.key === "ArrowRight") change(1);
      }}
    >
      <button
        type="button"
        aria-label="关闭预览"
        className={styles.btn_close}
        onClick={handleClose}
      >
        <XMarkIcon className={styles.icon} />
      </button>

      <div className={styles.image_wrapper} aria-live="polite">
        {failed || !urls[current] ? (
          <span className="text-white" role="status">
            图片加载失败
          </span>
        ) : (
          // eslint-disable-next-line nextjs/no-img-element
          <img
            key={current}
            onError={() => setFailed(true)}
            src={urls[current]}
            alt={`第 ${current + 1} 张图片，共 ${urls.length} 张`}
            style={{
              transform: `scale(${transform.scale}) rotate(${transform.rotate}deg)`,
            }}
          />
        )}
      </div>

      <button
        type="button"
        aria-label="上一张"
        disabled={isFirst}
        className={clsx(styles.btn_switch, styles.left, isFirst && styles.disabled)}
        onClick={() => change(-1)}
      >
        <ChevronLeftIcon className={styles.icon} />
      </button>
      <button
        type="button"
        aria-label="下一张"
        disabled={isLast}
        className={clsx(styles.btn_switch, styles.right, isLast && styles.disabled)}
        onClick={() => change(+1)}
      >
        <ChevronRightIcon className={styles.icon} />
      </button>

      {!failed && urls[current] && <ActionBar src={urls[current]} onChange={setTransform} />}
    </dialog>
  );
}

function ActionBar({
  src,
  onChange,
}: {
  src: string;
  onChange: (patch: SetStateAction<{ scale: number; rotate: number }>) => void;
}) {
  return (
    <div className={styles.footer}>
      <Space split={"|"} size={30}>
        <Space size={20}>
          <button
            type="button"
            title={"缩小图片"}
            onClick={() => {
              onChange((value) => ({
                scale: value.scale - 0.3,
              }));
            }}
          >
            <MinusCircleIcon className={styles.icon} />
          </button>
          <button
            type="button"
            title={"放大图片"}
            onClick={() => {
              onChange((value) => ({
                scale: value.scale + 0.3,
              }));
            }}
          >
            <PlusCircleIcon className={styles.icon} />
          </button>
        </Space>
        <Space size={20}>
          <button
            type="button"
            title={"下载"}
            onClick={() => {
              startTransition(async () => {
                try {
                  await downloadFileAsync(src);
                } catch (err) {
                  toast.error(`下载失败（${(err as Error).message}）`);
                }
              });
            }}
          >
            <ArrowDownTrayIcon className={styles.icon} />
          </button>
          <button
            type="button"
            title={"还原缩放"}
            onClick={() => {
              onChange({
                scale: 1,
                rotate: 0,
              });
            }}
          >
            <ReloadIcon className={styles.icon1} />
          </button>
        </Space>
        <Space size={20}>
          <button
            type="button"
            title={"向左旋转"}
            onClick={() => {
              onChange((value) => ({
                rotate: value.rotate - 90,
              }));
            }}
          >
            <RotateLeftIcon className={styles.icon1} />
          </button>
          <button
            type="button"
            title={"向右旋转"}
            onClick={() => {
              onChange((value) => ({
                rotate: value.rotate + 90,
              }));
            }}
          >
            <RotateRightIcon className={styles.icon1} />
          </button>
        </Space>
      </Space>
    </div>
  );
}

let popup: Root | undefined;
export default function previewImages(urls: string[], index?: number) {
  popup?.unmount();
  popup = createRoot(document.getElementById("popup")!);
  popup.render(
    <ImagePreview
      urls={urls}
      index={index}
      onClose={() => {
        popup?.unmount();
      }}
    />,
  );
}

export function previewImage(url: string) {
  previewImages([url]);
}
