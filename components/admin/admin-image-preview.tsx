"use client";

import { Button, Space } from "antd";
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusCircleIcon,
  PlusCircleIcon,
} from "@heroicons/react/24/outline";
import { useLocale } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { downloadFileAsync } from "@/lib/utils";
import AdminModal from "./admin-modal";

export default function AdminImagePreview({
  urls,
  index,
  onClose,
}: {
  urls: string[];
  index: number;
  onClose: () => void;
}) {
  const t = useAdminT();
  const rtl = localeDirection(parseLocale(useLocale())) === "rtl";
  const [current, setCurrent] = useState(index);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [downloadError, setDownloadError] = useState(false);
  const [downloading, startDownload] = useTransition();
  const first = current === 0;
  const last = current >= urls.length - 1;

  function change(step: number) {
    if (current + step < 0 || current + step >= urls.length) return;
    setFailed(false);
    setScale(1);
    setRotation(0);
    setDownloadError(false);
    setCurrent(current + step);
  }

  useEffect(() => {
    // AntD handles Escape and focus return. Arrow navigation remains available
    // independent of which preview toolbar control is currently focused.
    function key(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = (event.key === "ArrowLeft" ? -1 : 1) * (rtl ? -1 : 1);
      if (current + step < 0 || current + step >= urls.length) return;
      setFailed(false);
      setScale(1);
      setRotation(0);
      setDownloadError(false);
      setCurrent(current + step);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [current, rtl, urls.length]);

  const Previous = rtl ? ChevronRightIcon : ChevronLeftIcon;
  const Next = rtl ? ChevronLeftIcon : ChevronRightIcon;
  const iconSize = "size-5";
  return (
    <AdminModal
      open
      title={t("ops.image.title")}
      width={960}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button
            aria-label={t("ops.image.previous")}
            icon={<Previous className={iconSize} />}
            disabled={first}
            onClick={() => change(-1)}
          />
          <span>
            {current + 1} / {urls.length}
          </span>
          <Button
            aria-label={t("ops.image.next")}
            icon={<Next className={iconSize} />}
            disabled={last}
            onClick={() => change(1)}
          />
          {!failed && urls[current] && (
            <>
              <Button
                aria-label={t("ops.image.zoomOut")}
                title={t("ops.image.zoomOut")}
                icon={<MinusCircleIcon className={iconSize} />}
                disabled={scale <= 0.4}
                onClick={() => setScale((n) => Math.max(0.4, n - 0.3))}
              />
              <Button
                aria-label={t("ops.image.zoomIn")}
                title={t("ops.image.zoomIn")}
                icon={<PlusCircleIcon className={iconSize} />}
                disabled={scale >= 5}
                onClick={() => setScale((n) => Math.min(5, n + 0.3))}
              />
              <Button
                aria-label={t("ops.image.reset")}
                title={t("ops.image.reset")}
                icon={<ArrowPathIcon className={iconSize} />}
                onClick={() => {
                  setScale(1);
                  setRotation(0);
                }}
              />
              <Button
                aria-label={t("ops.image.rotateLeft")}
                title={t("ops.image.rotateLeft")}
                icon={<ArrowUturnLeftIcon className={iconSize} />}
                onClick={() => setRotation((n) => n - 90)}
              />
              <Button
                aria-label={t("ops.image.rotateRight")}
                title={t("ops.image.rotateRight")}
                icon={<ArrowUturnRightIcon className={iconSize} />}
                onClick={() => setRotation((n) => n + 90)}
              />
              <Button
                aria-label={t("ops.image.download")}
                title={t("ops.image.download")}
                icon={<ArrowDownTrayIcon className={iconSize} />}
                loading={downloading}
                onClick={() => {
                  setDownloadError(false);
                  startDownload(async () => {
                    try {
                      await downloadFileAsync(urls[current]);
                    } catch {
                      setDownloadError(true);
                    }
                  });
                }}
              />
            </>
          )}
          <Button type="primary" onClick={onClose} aria-label={t("ops.image.close")}>
            {t("ops.image.close")}
          </Button>
        </Space>
      }
    >
      <div
        className="flex h-[min(62vh,630px)] items-center justify-center overflow-hidden rounded-lg"
        style={{ background: "#fff" }}
        aria-live="polite"
      >
        {failed || !urls[current] ? (
          <span role="status" className="text-[#757575]">
            {t("ops.image.failed")}
          </span>
        ) : (
          // The authorized image URL and its exact preview pixels are preserved.
          // eslint-disable-next-line nextjs/no-img-element
          <img
            key={current}
            src={urls[current]}
            onError={() => setFailed(true)}
            alt={t("ops.image.position", { n: current + 1, total: urls.length })}
            className="max-h-full max-w-full object-contain"
            style={{ transform: `scale(${scale}) rotate(${rotation}deg)` }}
          />
        )}
      </div>
      {downloadError && (
        <p role="alert" className="mt-2 text-red-700">
          {t("ops.image.downloadFailed")}
        </p>
      )}
    </AdminModal>
  );
}
