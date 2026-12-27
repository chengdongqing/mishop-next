"use client";
import { FormTextarea, FormInput } from "@/components/ui/form-fields";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import { operateAfterSale, submitAfterSale } from "@/modules/after-sales/actions";
import { useRouter } from "next/navigation";
import { useAdminT } from "@/i18n/admin/client";
import { orderError } from "@/app/admin/orders/error-message";
type Action = "request" | "approve" | "reject" | "withdraw" | "ship-return" | "receive-return";
const labels: Record<Action, string> = {
  request: "申请售后",
  approve: "审核通过",
  reject: "驳回申请",
  withdraw: "撤回申请",
  "ship-return": "填写退货物流",
  "receive-return": "确认收到退货",
};
export default function AfterSaleControl({
  action,
  id,
  admin = false,
}: {
  action: Action;
  id: number;
  admin?: boolean;
}) {
  const t = useAdminT();
  const router = useRouter(),
    [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [company, setCompany] = useState(""),
    [tracking, setTracking] = useState(""),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  const needsReason = ["request", "approve", "reject", "receive-return"].includes(action),
    shipping = action === "ship-return";
  function submit() {
    setError("");
    start(async () => {
      try {
        const result =
          action === "request"
            ? await submitAfterSale({ orderId: id, reason })
            : await operateAfterSale({ requestId: id, action, note: reason, company, tracking });
        if (!result.ok) {
          setError(admin ? orderError(result.error, t) : result.error);
          return;
        }
        setOpen(false);
        router.refresh();
      } catch {
        setError(admin ? t("order.afterSaleError") : "操作结果未确认，请刷新核对");
      }
    });
  }
  const label =
    admin && (action === "approve" || action === "reject" || action === "receive-return")
      ? t(`order.action.${action}`)
      : labels[action];
  const invalid =
    (needsReason && reason.trim().length < 2) ||
    (shipping && (!company.trim() || tracking.trim().length < 3));
  const fields = (
    <div className={admin ? "space-y-3 text-sm" : "space-y-2"}>
      {needsReason && (
        <label className="block">
          {admin ? t("order.response") : "处理说明"}
          <FormTextarea
            className="block w-full rounded border border-neutral-300 p-2 mt-1"
            rows={3}
            maxLength={500}
            value={reason}
            disabled={admin && pending}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      )}
      {shipping && (
        <>
          <label className="block">
            快递公司
            <FormInput
              className="block w-full rounded border border-neutral-300 p-2"
              value={company}
              disabled={admin && pending}
              onChange={(e) => setCompany(e.target.value)}
            />
          </label>
          <label className="block">
            运单号
            <FormInput
              className="block w-full rounded border border-neutral-300 p-2"
              value={tracking}
              disabled={admin && pending}
              onChange={(e) => setTracking(e.target.value)}
            />
          </label>
        </>
      )}
      <p className="text-xs text-neutral-500">
        {action === "request"
          ? "提交整单售后申请，未发货为仅退款，已发货为退货退款。"
          : action === "receive-return"
            ? admin
              ? t("order.receiveNote")
              : "仅在确认实际收到退货后操作。"
            : action === "approve"
              ? admin
                ? t("order.approveNote")
                : "审核通过不等于退款完成。"
              : admin
                ? t("order.reviewNote")
                : "请核对操作内容。"}
      </p>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </div>
  );
  return (
    <div className="inline-block align-top">
      <Button
        type="button"
        outlined
        size="small"
        className="w-auto px-3"
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </Button>
      {admin ? (
        <AdminModal
          open={open}
          title={label}
          width={440}
          maskClosable={false}
          confirmLoading={pending}
          okButtonProps={{ disabled: invalid, danger: action === "reject" }}
          onCancel={() => setOpen(false)}
          onOk={submit}
        >
          {fields}
        </AdminModal>
      ) : (
        open && (
          <div className="mt-2 rounded-lg bg-neutral-50 border border-neutral-200 p-3 space-y-2 text-sm">
            {fields}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="small"
                className="w-auto px-3"
                loading={pending}
                disabled={invalid}
                onClick={submit}
              >
                确认
              </Button>
              <Button
                type="button"
                outlined
                gray
                size="small"
                disabled={pending}
                className="w-auto px-3"
                onClick={() => setOpen(false)}
              >
                取消
              </Button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
