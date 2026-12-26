"use client";

import "@ant-design/v5-patch-for-react-19";
import { Button, ConfigProvider, Modal, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import enUS from "antd/locale/en_US";
import arEG from "antd/locale/ar_EG";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import {
  useRef,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";

type Options = {
  title?: ReactNode;
  width?: string | number;
  footer?: ReactNode;
  closable?: boolean;
  maskClosable?: boolean;
  okText?: ReactNode;
  cancelText?: ReactNode;
  closeOnOk?: boolean;
  confirmLoading?: boolean;
  onOk?: () => void | Promise<void>;
  onCancel?: () => void;
};
type Props = PropsWithChildren<
  Options & {
    open: boolean;
    afterClose?: () => void;
    closeLabel?: string;
    focusTriggerAfterClose?: boolean;
  }
>;

function appearance() {
  return (
    document.documentElement.lang +
    "|" +
    (document.documentElement.classList.contains("dark") ? "dark" : "light") +
    "|" +
    (document.documentElement.dataset.mishopVisualPreview ?? "classic")
  );
}
function subscribeAppearance(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "lang", "dir", "data-theme", "data-mishop-visual-preview"],
  });
  return () => observer.disconnect();
}

function workspace() {
  return (
    document.querySelector<HTMLElement>(
      ".storefront:not([data-admin-layout]), [data-account-layout], [data-auth-layout], [data-reset-layout]",
    ) ?? document.body
  );
}

/** Controlled Ant Design dialog. Keeping it in the caller's React tree also
 * preserves router and other contexts for interactive content. */
export function ShopDialog({
  open,
  title,
  width = 750,
  footer,
  closable = true,
  maskClosable = true,
  okText,
  cancelText,
  closeOnOk,
  confirmLoading,
  onOk,
  onCancel,
  afterClose,
  closeLabel,
  focusTriggerAfterClose = true,
  children,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const busyRef = useRef(false);
  const pending = busy || confirmLoading;
  const appearanceKey = useSyncExternalStore(subscribeAppearance, appearance, () => "zh-CN|light");
  const [language, mode, visualStyle] = appearanceKey.split("|");
  const locale = parseLocale(language);
  const direction = localeDirection(locale);
  const t = createShopT(locale);
  const dark = mode === "dark";
  const tokens = typeof document === "undefined" ? undefined : getComputedStyle(workspace());
  const token = (key: string, fallback: string) => tokens?.getPropertyValue(key).trim() || fallback;
  const antdLocale =
    locale === "zh-TW" ? zhTW : locale === "en" ? enUS : locale === "ar" ? arEG : zhCN;
  const okLabel = okText === undefined ? t("shopHome.confirm") : okText;
  const cancelLabel = cancelText === undefined ? t("shopHome.cancel") : cancelText;

  function cancel() {
    if (pending || busyRef.current) return;
    setFailed(false);
    onCancel?.();
  }

  async function confirm() {
    if (pending || busyRef.current) return;
    setFailed(false);
    busyRef.current = true;
    setBusy(true);
    try {
      const result = onOk?.();
      await result;
      if (closeOnOk || result instanceof Promise) onCancel?.();
    } catch {
      setFailed(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <ConfigProvider
      locale={antdLocale}
      direction={direction}
      button={{ autoInsertSpace: false }}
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
          motion:
            typeof window === "undefined" ||
            !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
        },
        components: { Modal: { titleFontSize: 18 } },
      }}
    >
      <Modal
        open={open}
        title={title ?? <span className="sr-only">{t("shopHome.dialogPrompt")}</span>}
        width={width}
        centered
        getContainer={workspace}
        destroyOnHidden
        focusTriggerAfterClose={focusTriggerAfterClose}
        closable={
          closable
            ? { disabled: !!pending, "aria-label": closeLabel ?? t("shopHome.close") }
            : false
        }
        keyboard={closable && !pending}
        maskClosable={maskClosable && !pending}
        onCancel={cancel}
        afterClose={afterClose}
        styles={{
          ...(visualStyle === "glass"
            ? {}
            : {
                content: {
                  border: "1px solid " + token("--color-border", "#e0e0e0"),
                  boxShadow: "0 24px 72px rgb(0 0 0 / 22%)",
                },
              }),
          ...(!title ? { header: { marginBottom: 0, padding: 0 } } : {}),
          body: { paddingTop: 8 },
        }}
        footer={
          footer !== undefined ? (
            footer
          ) : (
            <>
              {cancelLabel && (
                <Button
                  aria-label={typeof cancelLabel === "string" ? cancelLabel : undefined}
                  disabled={pending}
                  onClick={cancel}
                >
                  {cancelLabel}
                </Button>
              )}
              {okLabel && (
                <Button
                  aria-label={typeof okLabel === "string" ? okLabel : undefined}
                  type="primary"
                  loading={pending}
                  onClick={confirm}
                >
                  {okLabel}
                </Button>
              )}
            </>
          )
        }
      >
        {children}
        {failed && (
          <p role="alert" className="mt-3 text-sm text-[var(--color-error)]">
            {t("shopHome.actionUnconfirmed")}
          </p>
        )}
      </Modal>
    </ConfigProvider>
  );
}

type OpenOptions = Options & {
  content?: ReactNode | ((close: () => void, setBusy: (value: boolean) => void) => ReactNode);
  closeLabel?: string;
};
let closeExisting: (() => void) | undefined;
let generation = 0;

/** Imperative dialogs contain only context-independent content. All storefront
 * modal chrome and approval behavior is shared with controlled dialogs. */
function open(options: OpenOptions) {
  const id = ++generation;
  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  closeExisting?.();
  const host = workspace().appendChild(document.createElement("div"));
  const root = createRoot(host);
  let requestClose: (() => void) | undefined;
  let cleaned = false;
  let canceled = false;
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    if (closeExisting === close) closeExisting = undefined;
    queueMicrotask(() => {
      root.unmount();
      host.remove();
      if (generation === id && previousFocus?.isConnected) previousFocus.focus();
    });
  }
  function close() {
    if (requestClose) requestClose();
    else cleanup();
  }
  closeExisting = close;
  const { content, onCancel, confirmLoading, ...props } = options;
  function Dialog() {
    const [visible, setVisible] = useState(true);
    const [formBusy, setFormBusy] = useState(false);
    requestClose = () => setVisible(false);
    return (
      <ShopDialog
        {...props}
        open={visible}
        focusTriggerAfterClose={false}
        confirmLoading={formBusy || confirmLoading}
        onCancel={() => {
          if (canceled) return;
          canceled = true;
          setVisible(false);
          onCancel?.();
        }}
        afterClose={cleanup}
      >
        {typeof content === "function" ? content(close, setFormBusy) : content}
      </ShopDialog>
    );
  }
  root.render(<Dialog />);
  return close;
}

function alert(message: ReactNode, onOk?: () => void) {
  const t = createShopT(document.documentElement.lang);
  return open({
    title: t("shopHome.dialogPrompt"),
    width: 480,
    content: <div className="whitespace-pre-wrap break-words leading-relaxed">{message}</div>,
    maskClosable: false,
    cancelText: null,
    closeOnOk: true,
    closable: false,
    onOk,
  });
}

function confirm(message: ReactNode, options: Options) {
  const t = createShopT(document.documentElement.lang);
  return open({
    title: t("shopHome.dialogPrompt"),
    width: 480,
    content: <div className="whitespace-pre-wrap break-words leading-relaxed">{message}</div>,
    maskClosable: false,
    closeOnOk: true,
    ...options,
  });
}

const shopDialog = { open, alert, confirm };
export default shopDialog;
