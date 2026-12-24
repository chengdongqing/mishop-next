"use client";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import { operateAfterSale, submitAfterSale } from "@/modules/after-sales/actions";
import { useRouter } from "next/navigation";
type Action = "request" | "approve" | "reject" | "withdraw" | "ship-return" | "receive-return";
const labels: Record<Action, string> = {
  request: "申请售后",
  approve: "审核通过",
  reject: "驳回申请",
  withdraw: "撤回申请",
  "ship-return": "填写退货物流",
  "receive-return": "确认收到退货",
};
export default function AfterSaleControl({ action, id }: { action: Action; id: number }) {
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
          setError(result.error);
          return;
        }
        setOpen(false);
        router.refresh();
      } catch {
        setError("操作结果未确认，请刷新核对");
      }
    });
  }
  return (
    <div className="inline-block align-top">
      <Button
        type="button"
        outlined
        size="small"
        className="w-auto px-3"
        onClick={() => setOpen((v) => !v)}
      >
        {labels[action]}
      </Button>
      {open && (
        <div className="mt-2 rounded-lg bg-neutral-50 border border-neutral-200 p-3 space-y-2 text-sm">
          {needsReason && (
            <label className="block">
              处理说明
              <textarea
                className="block w-full rounded border border-neutral-300 p-2 mt-1"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          {shipping && (
            <>
              <label className="block">
                快递公司
                <input
                  className="block w-full rounded border border-neutral-300 p-2"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </label>
              <label className="block">
                运单号
                <input
                  className="block w-full rounded border border-neutral-300 p-2"
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                />
              </label>
            </>
          )}
          <p className="text-xs text-neutral-500">
            {action === "request"
              ? "提交整单售后申请，未发货为仅退款，已发货为退货退款。"
              : action === "receive-return"
                ? "仅在确认实际收到退货后操作。"
                : action === "approve"
                  ? "审核通过不等于退款完成。"
                  : "请核对操作内容。"}
          </p>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="small"
              className="w-auto px-3"
              loading={pending}
              disabled={
                (needsReason && reason.trim().length < 2) ||
                (shipping && (!company.trim() || tracking.trim().length < 3))
              }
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
      )}
    </div>
  );
}
