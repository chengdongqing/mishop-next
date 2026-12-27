"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { useEffect, useRef, useState } from "react";
import { Button as AntButton } from "antd";
import { useRouter } from "next/navigation";
import { useShopT } from "@/i18n/shop/client";
import { OrderStatus } from "@/enums/order";
import { eligibleAfterSaleKind } from "@/modules/after-sales/states";
import { submitAfterSale } from "@/modules/after-sales/actions";
import Button from "@/components/ui/button";
import { ShopDialog } from "@/components/ui/shop-dialog";
import toast from "@/components/ui/toast";

export function BuyerRefundButton({
  orderId,
  status,
  paid,
  hasActive = false,
}: {
  orderId: number;
  status: OrderStatus;
  paid: boolean;
  hasActive?: boolean;
}) {
  const kind = eligibleAfterSaleKind(status, paid);
  const t = useShopT(),
    router = useRouter();
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [submitted, setSubmitted] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    if (!hasActive) setSubmitted(false);
  }, [hasActive]);
  if (!kind || hasActive || submitted) return null;
  const label = t(
    status === OrderStatus.COMPLETED ? "shop.requestAfterSales" : "shop.requestRefund",
  );
  const normalized = reason.trim();
  async function submit() {
    if (busy.current || normalized.length < 2 || normalized.length > 500 || !kind) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const result = await submitAfterSale({ orderId, reason: normalized, expectedKind: kind });
      if (!result.ok) {
        const key =
          result.error === "该订单已有进行中的售后申请"
            ? "shop.refundRequestDuplicate"
            : result.error === "订单履约状态已变化，请重新确认售后类型"
              ? "shop.refundRequestChanged"
              : result.error === "请输入有效的售后原因"
                ? "shop.refundRequestReasonInvalid"
                : result.error === "请先登录"
                  ? "shop.refundRequestSignin"
                  : result.error === "该订单不支持申请售后" ||
                      result.error === "模拟支付订单仅可在本地开发环境处理"
                    ? "shop.refundRequestUnavailable"
                    : "shop.refundRequestError";
        setError(t(key));
        return;
      }
      setSubmitted(true);
      setOpen(false);
      toast.success(t("shop.refundRequestSubmitted"));
      router.refresh();
    } catch {
      setError(t("shop.refundRequestError"));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <>
      <Button
        outlined
        size="small"
        type="button"
        onClick={() => {
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <ShopDialog
        open={open}
        title={label}
        width={440}
        maskClosable={false}
        confirmLoading={pending}
        onCancel={() => {
          if (!busy.current) setOpen(false);
        }}
        footer={
          <div className="flex justify-end gap-2">
            <AntButton
              aria-label={t("shopHome.cancel")}
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t("shopHome.cancel")}
            </AntButton>
            <AntButton
              aria-label={t("shop.refundRequestSubmit")}
              type="primary"
              loading={pending}
              disabled={normalized.length < 2 || normalized.length > 500}
              onClick={submit}
            >
              {t("shop.refundRequestSubmit")}
            </AntButton>
          </div>
        }
      >
        <div className="grid gap-4 text-sm text-[var(--color-text-secondary)]">
          <p className="m-0 leading-relaxed">
            {t(kind === "refund" ? "shop.refundRequestUnshipped" : "shop.refundRequestShipped")}
          </p>
          <p className="m-0 text-xs leading-relaxed text-[var(--color-text-muted)]">
            {t("shop.refundRequestReview")}
          </p>
          <div className="grid gap-2">
            <label
              className="block text-sm font-medium text-[var(--color-text-primary)]"
              htmlFor={`refund-reason-${orderId}`}
            >
              {t("shop.refundRequestReason")}
            </label>
            <FormTextarea
              id={`refund-reason-${orderId}`}
              rows={4}
              required
              maxLength={500}
              disabled={pending}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("shop.refundRequestReasonPlaceholder")}
              className="block w-full resize-y"
            />
          </div>
          {error && (
            <p role="alert" className="text-[var(--color-error)]">
              {error}
            </p>
          )}
        </div>
      </ShopDialog>
    </>
  );
}
