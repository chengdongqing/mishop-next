"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "antd";
import AdminModal from "@/components/admin/admin-modal";
import { useAdminT } from "@/i18n/admin/client";
import { submitWholeOrderRefund } from "@/services/payments";
export default function RefundButton({
  id,
  amount,
  state,
}: {
  id: number;
  amount: string;
  state: string | null;
}) {
  const t = useAdminT(),
    router = useRouter();
  const [open, setOpen] = useState(false),
    [error, setError] = useState(false),
    [busy, start] = useTransition();
  const label = state ? t("order.refund.check") : t("order.refund.submit");
  return (
    <>
      <Button
        size="small"
        onClick={() => {
          setError(false);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <AdminModal
        open={open}
        title={label}
        onCancel={() => {
          if (!busy) setOpen(false);
        }}
        confirmLoading={busy}
        maskClosable={false}
        onOk={() =>
          start(async () => {
            try {
              const result = await submitWholeOrderRefund(id);
              if (!result.ok) {
                setError(true);
                return;
              }
              setOpen(false);
              router.refresh();
            } catch {
              setError(true);
            }
          })
        }
      >
        <p>{t("order.refund.confirm", { amount })}</p>
        {error && <p role="alert">{t("order.refund.error")}</p>}
      </AdminModal>
    </>
  );
}
