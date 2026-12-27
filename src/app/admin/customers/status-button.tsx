"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton } from "antd";
import { updateCustomerStatus, forceCustomerLogout } from "./actions";
export default function StatusButton({
  id,
  name,
  enabled,
  forceLogout = false,
}: {
  id: number;
  name: string;
  enabled: boolean;
  forceLogout?: boolean;
}) {
  const t = useAdminT();
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const label = forceLogout
    ? t("catalog.forceLogout")
    : enabled
      ? t("catalog.disableAccount")
      : t("catalog.enableAccount");
  return (
    <>
      <Button
        type="button"
        outlined
        size="small"
        className="w-auto rounded-md px-3"
        onClick={() => {
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <AdminModal
        title={label}
        open={open}
        width={440}
        confirmLoading={pending}
        closable={!pending}
        maskClosable={!pending}
        onCancel={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-3">
            <AntdButton
              aria-label={t("common.cancel")}
              htmlType="button"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t("common.cancel")}
            </AntdButton>
            <AntdButton
              aria-label={label}
              type="primary"
              danger={enabled || forceLogout}
              htmlType="button"
              loading={pending}
              onClick={() => {
                if (reason.trim().length < 2) {
                  setError(t("catalog.reasonRequired"));
                  return;
                }
                startTransition(async () => {
                  try {
                    const result = forceLogout
                      ? await forceCustomerLogout({ id, reason })
                      : await updateCustomerStatus({ id, expected: enabled, reason });
                    if (result.ok) setOpen(false);
                    else setError(catalogError(t, result.error));
                  } catch {
                    setError(t("catalog.operationUnconfirmed"));
                  }
                });
              }}
            >
              {label}
            </AntdButton>
          </div>
        }
      >
        <div className="space-y-3 text-sm">
          <p>
            {t("catalog.customerLabel")}
            {name} · #{id}
          </p>
          <p className="text-neutral-600">
            {forceLogout
              ? t("catalog.forceNote")
              : enabled
                ? t("catalog.disableNote")
                : t("catalog.enableNote")}
          </p>
          <label className="block">
            {t("catalog.reason")}
            {enabled && !forceLogout && (
              <span className="ms-2 text-xs text-neutral-500">{t("catalog.reasonVisible")}</span>
            )}
            <FormTextarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={240}
              rows={3}
              disabled={pending}
              className="mt-1 w-full rounded-lg border border-neutral-300 p-2"
              placeholder={t("catalog.reasonPlaceholder")}
            />
          </label>
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
        </div>
      </AdminModal>
    </>
  );
}
