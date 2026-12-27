"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton } from "antd";
import { submitAdminAfterSale } from "@/modules/after-sales/actions";
import type { afterSaleKind } from "@/modules/after-sales/states";
import { useAdminT } from "@/i18n/admin/client";
import { orderError } from "../error-message";

export default function AdminAfterSaleButton({
  orderId,
  kind,
}: {
  orderId: number;
  kind: keyof typeof afterSaleKind;
}) {
  const t = useAdminT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        outlined
        className="w-auto rounded-lg px-4"
        onClick={() => {
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        {t("order.afterSaleStart")} · {t(`order.afterSaleKind.${kind}`)}
      </Button>
      <AdminModal
        open={open}
        title={t("order.afterSaleStart")}
        width={440}
        confirmLoading={pending}
        maskClosable={!pending}
        closable={!pending}
        onCancel={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-3">
            <AntdButton
              aria-label={t("common.cancel")}
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t("common.cancel")}
            </AntdButton>
            <AntdButton
              aria-label={t("order.afterSaleSubmit")}
              type="primary"
              loading={pending}
              disabled={reason.trim().length < 2}
              onClick={() => {
                setError("");
                startTransition(async () => {
                  try {
                    const result = await submitAdminAfterSale({ orderId, reason });
                    if (!result.ok) {
                      setError(orderError(result.error, t));
                      return;
                    }
                    setOpen(false);
                    router.refresh();
                  } catch {
                    setError(t("order.afterSaleError"));
                  }
                });
              }}
            >
              {t("order.afterSaleSubmit")}
            </AntdButton>
          </div>
        }
      >
        <div className="space-y-4 text-sm text-neutral-700">
          <p className="font-medium">{t(`order.afterSaleKind.${kind}`)}</p>
          <p>{t("order.afterSaleNotice")}</p>
          <label className="block">
            {t("order.afterSaleReason")}
            <FormTextarea
              className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white p-3 outline-none focus:border-primary"
              rows={4}
              maxLength={500}
              value={reason}
              disabled={pending}
              onChange={(event) => setReason(event.target.value)}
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
