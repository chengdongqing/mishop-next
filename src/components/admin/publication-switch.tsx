"use client";

import { useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { Switch, Tooltip } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import AdminModal from "./admin-modal";

export default function PublicationSwitch({
  enabled,
  disabled,
  name,
  action,
  unconfirmed,
  onOpen,
  ready = true,
  children,
  submit,
}: {
  enabled: boolean;
  disabled?: boolean;
  name: string;
  action: string;
  unconfirmed: string;
  onOpen?: () => void;
  ready?: boolean;
  children?: ReactNode;
  submit: () => Promise<string | undefined>;
}) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const inFlight = useRef(false);
  // Next applies the revalidated row with the action result. A rejected action keeps the original prop.
  const [checked, setChecked] = useOptimistic(enabled);
  function confirm() {
    if (!open || disabled || !ready || pending || inFlight.current) return;
    inFlight.current = true;
    setOpen(false);
    setError("");
    start(async () => {
      setChecked(!enabled);
      try {
        const message = await submit();
        if (message) setError(message);
      } catch {
        setError(unconfirmed);
      } finally {
        inFlight.current = false;
      }
    });
  }
  return (
    <div className="max-w-48">
      <Tooltip title={action}>
        <span className="inline-flex">
          <Switch
            aria-label={action + " " + name}
            checked={checked}
            aria-busy={pending || undefined}
            disabled={disabled}
            onChange={() => {
              if (disabled || open || pending || inFlight.current) return;
              setError("");
              setOpen(true);
              onOpen?.();
            }}
          />
        </span>
      </Tooltip>
      {open && (
        <AdminModal
          open
          title={action}
          width={420}
          okText={action}
          okButtonProps={{ danger: enabled, disabled: disabled || !ready }}
          maskClosable={false}
          onCancel={() => setOpen(false)}
          onOk={confirm}
        >
          <p className="wrap-anywhere">{t("catalog.confirmPublication", { action, name })}</p>
          {children}
        </AdminModal>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
