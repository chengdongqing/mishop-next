"use client";

import "@ant-design/v5-patch-for-react-19";
import { ConfigProvider, Modal, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import enUS from "antd/locale/en_US";
import arEG from "antd/locale/ar_EG";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

interface Options {
  title: string;
  closeLabel: string;
  content: (close: () => void, setBusy: (busy: boolean) => void) => ReactNode;
}
let closeExisting: (() => void) | undefined;

/** Storefront-specific complex form dialog. Keep authentication, simple
 * confirmations, image preview and payment on their existing paths. */
export function openShopFormModal(options: Options) {
  closeExisting?.();
  const workspace =
    document.querySelector<HTMLElement>(".storefront:not([data-admin-layout])") ?? document.body;
  const host = workspace.appendChild(document.createElement("div"));
  const portal = workspace.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const locale = parseLocale(document.documentElement.lang);
  const direction = localeDirection(locale);
  const dark = document.documentElement.classList.contains("dark");
  const antdLocale =
    locale === "zh-TW" ? zhTW : locale === "en" ? enUS : locale === "ar" ? arEG : zhCN;
  const tokens = getComputedStyle(workspace);
  const token = (key: string, fallback: string) => tokens.getPropertyValue(key).trim() || fallback;
  let forceClose: (() => void) | undefined;
  let cleaned = false;

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    if (closeExisting === close) closeExisting = undefined;
    queueMicrotask(() => {
      root.unmount();
      host.remove();
      portal.remove();
    });
  }
  function close() {
    if (forceClose) forceClose();
    else cleanup();
  }
  closeExisting = close;

  function Dialog() {
    const [open, setOpen] = useState(true);
    const [busy, setBusy] = useState(false);
    forceClose = () => setOpen(false);
    const cancel = () => {
      if (!busy) setOpen(false);
    };
    return (
      <ConfigProvider
        locale={antdLocale}
        direction={direction}
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: token("--action-bg", "#be4900"),
            colorText: token("--color-text-primary", dark ? "#f1f1f1" : "#333"),
            colorTextSecondary: token("--color-text-secondary", dark ? "#d4d4d4" : "#616161"),
            colorBgElevated: token("--color-bg", dark ? "#141414" : "#fff"),
            colorBorder: token("--color-border", dark ? "#494949" : "#e0e0e0"),
            borderRadius: 8,
            borderRadiusLG: 16,
            fontSize: 14,
            motion: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          },
          components: { Modal: { titleFontSize: 18 } },
        }}
      >
        <Modal
          title={
            <div className="flex items-center justify-between gap-4">
              <span>{options.title}</span>
              <button
                type="button"
                aria-label={options.closeLabel}
                title={options.closeLabel}
                disabled={busy}
                onClick={cancel}
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-[8px] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XMarkIcon aria-hidden="true" className="size-5" />
              </button>
            </div>
          }
          open={open}
          centered
          width={680}
          getContainer={() => portal}
          footer={null}
          styles={{
            content: {
              border: "1px solid " + token("--color-border", "#e0e0e0"),
              boxShadow: "0 24px 72px rgb(0 0 0 / 22%)",
            },
            body: { paddingTop: 8 },
          }}
          closable={false}
          maskClosable={!busy}
          keyboard={!busy}
          onCancel={cancel}
          afterClose={cleanup}
          destroyOnHidden
          focusTriggerAfterClose
        >
          {options.content(() => setOpen(false), setBusy)}
        </Modal>
      </ConfigProvider>
    );
  }
  root.render(<Dialog />);
}
