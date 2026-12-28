"use client";

import { Modal, type ModalProps } from "antd";
import { useRef, useState, type PropsWithChildren } from "react";
import { useAdminT } from "@/i18n/admin/client";
import AdminAntdProvider from "./antd-provider";

type Props = PropsWithChildren<Omit<ModalProps, "onOk" | "onCancel" | "getContainer">> & {
  closeOnOk?: boolean;
  onOk?: () => void | Promise<void>;
  onCancel?: () => void;
};

const popupContainer = () => document.getElementById("popup") ?? document.body;

/**
 * Administrative dialogs preserve explicit approval, asynchronous loading and
 * cancellation semantics. This adapter is intentionally not used by the storefront.
 */
export default function AdminModal({
  open,
  children,
  closable = true,
  maskClosable = true,
  keyboard = true,
  confirmLoading,
  closeOnOk,
  onOk,
  onCancel,
  okText,
  cancelText,
  cancelButtonProps,
  okButtonProps,
  ...props
}: Props) {
  const t = useAdminT();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const pending = busy || confirmLoading;
  const confirmLabel = okText ?? t("common.confirm");
  const cancelLabel = cancelText ?? t("common.cancel");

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
      await onOk?.();
      if (closeOnOk) onCancel?.();
    } catch {
      // Do not expose internal backend details or close a failed confirmation.
      setFailed(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminAntdProvider>
      <Modal
        {...props}
        open={open}
        centered
        destroyOnHidden
        getContainer={popupContainer}
        closable={closable && !pending}
        keyboard={keyboard && closable && !pending}
        mask={{ closable: maskClosable && !pending }}
        confirmLoading={pending}
        okText={confirmLabel}
        cancelText={cancelLabel}
        // AntD may add decorative spacing to two-Hanzi button captions; use
        // the canonical translated phrase as the accessible control name.
        okButtonProps={{
          "aria-label": typeof confirmLabel === "string" ? confirmLabel : undefined,
          ...okButtonProps,
        }}
        cancelButtonProps={{
          "aria-label": typeof cancelLabel === "string" ? cancelLabel : undefined,
          ...cancelButtonProps,
          disabled: pending || cancelButtonProps?.disabled,
        }}
        onCancel={cancel}
        onOk={confirm}
      >
        {children}
        {failed && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {t("common.error")}
          </p>
        )}
      </Modal>
    </AdminAntdProvider>
  );
}
