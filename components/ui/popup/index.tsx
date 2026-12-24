import Button from "@/components/ui/button";
import CloseIcon from "@/components/ui/close-icon";
import clsx from "clsx";
import {
  PropsWithChildren,
  ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { createRoot, Root } from "react-dom/client";
import styles from "./styles.module.css";

export interface PopupProps extends PropsWithChildren {
  // 是否弹出
  open: boolean;
  // 标题
  title?: ReactNode;
  // 宽度
  width?: number | string;
  // 底部内容
  footer?: ReactNode;
  // 是否可关闭
  closable?: boolean;
  // 点击蒙层是否可关闭
  maskClosable?: boolean;
  // 确认按钮文本
  okText?: ReactNode;
  // 取消按钮文本
  cancelText?: ReactNode;
  // 点击确定时关闭
  closeOnOk?: boolean;
  // 确定按钮loading
  confirmLoading?: boolean;

  // 点击确认回调
  onOk?: () => void | Promise<void>;
  // 点击取消回调
  onCancel?: () => void;
}

function Popup({
  open,
  title,
  width,
  footer,
  closable = true,
  maskClosable = true,
  okText = "确定",
  cancelText = "取消",
  closeOnOk,
  confirmLoading,
  children,
  onOk,
  onCancel,
}: PopupProps) {
  const [failed, setFailed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [loading, startTransition] = useTransition();
  const finalLoading = loading || confirmLoading;

  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    setFailed(false);
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      clearTimeout(timer.current);
      if (element.open) element.close();
      document.body.style.overflow = overflow;
      queueMicrotask(() => {
        if (previousFocus?.isConnected && !document.querySelector("dialog[open]"))
          previousFocus.focus();
      });
    };
  }, [open]);

  function handleClose() {
    if (closing) return;
    setClosing(true);
    timer.current = setTimeout(() => {
      onCancel?.();
      setClosing(false);
    }, 500);
  }

  function handleOk() {
    if (closing || finalLoading) return;
    setFailed(false);
    let ok: Promise<void> | void;
    try {
      ok = onOk?.();
    } catch {
      setFailed(true);
      return;
    }
    if (ok instanceof Promise) {
      startTransition(async () => {
        try {
          await ok;
          handleClose();
        } catch {
          setFailed(true);
        }
      });
    } else if (closeOnOk) {
      handleClose();
    }
  }

  if (!open) {
    return null;
  }

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : "提示"}
      aria-describedby={!title ? titleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (closable && !finalLoading) handleClose();
      }}
      className={clsx(styles.popup, closing && styles.closing)}
    >
      <div style={{ width }} className={clsx(styles.container, "dark:!bg-[#181818]")}>
        <div className={clsx(styles.header, !title && styles.headless)} dir={"ltr"}>
          {!!title && (
            <div id={titleId} className={styles.title}>
              {title}
            </div>
          )}
          {closable && (
            <CloseIcon
              aria-label="关闭"
              type="button"
              disabled={finalLoading}
              onClick={handleClose}
            />
          )}
        </div>
        <div id={title ? undefined : titleId} className={styles.body} dir={"ltr"}>
          {children}
          {failed && (
            <p role="alert" className="text-center text-[var(--color-error)]">
              操作未能确认，请刷新后核对结果
            </p>
          )}
        </div>
        {footer !== undefined ? (
          footer
        ) : (
          <div className={styles.footer}>
            <div className={"inline-flex gap-x-3.5"}>
              {!!okText && (
                <Button loading={finalLoading} onClick={handleOk}>
                  {okText}
                </Button>
              )}
              {!!cancelText && (
                <Button gray disabled={finalLoading} onClick={handleClose}>
                  {cancelText}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        aria-hidden="true"
        className={clsx(styles.mask, "dark:!bg-[hsla(0,0%,100%,.5)]")}
        onClick={() => {
          if (maskClosable && !finalLoading) {
            handleClose();
          }
        }}
      />
      <div data-dialog-toast="" />
    </dialog>,
    document.getElementById("popup")!,
  );
}

let popup: Root | undefined;

function open(props: Omit<PopupProps, "open" | "children"> & { content?: ReactNode }) {
  popup?.unmount();
  const root = createRoot(document.getElementById("popup")!);
  popup = root;
  function close() {
    if (popup !== root) return;
    popup = undefined;
    root.unmount();
  }
  root.render(
    <Popup
      open
      {...props}
      onCancel={() => {
        close();
        props.onCancel?.();
      }}
    >
      {props.content}
    </Popup>,
  );

  return close;
}

function alert(title: ReactNode, onOk?: () => void) {
  return open({
    width: 480,
    content: <div className={styles.message}>{title}</div>,
    maskClosable: false,
    cancelText: null,
    closeOnOk: true,
    closable: false,
    onOk,
  });
}

function confirm(title: ReactNode, props: Omit<PopupProps, "open" | "children">) {
  return open({
    width: 480,
    content: <div className={clsx(styles.message, styles.confirm)}>{title}</div>,
    maskClosable: false,
    closeOnOk: true,
    ...props,
  });
}

Popup.open = open;
Popup.alert = alert;
Popup.confirm = confirm;

export default Popup;
