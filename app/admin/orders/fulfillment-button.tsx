"use client";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import Popup from "@/components/ui/popup";
import { OrderStatus } from "@/enums/order";
import { completeFulfillment, closeUnpaidOrder } from "./actions";

export default function FulfillmentButton({
  id,
  number,
  status,
  compact = false,
}: {
  id: number;
  number: string;
  status: OrderStatus;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  if (
    status !== OrderStatus.PENDING_PACKING &&
    status !== OrderStatus.PENDING_SHIPPING &&
    status !== OrderStatus.PENDING_PAYMENT
  )
    return null;
  const closing = status === OrderStatus.PENDING_PAYMENT;
  const shipping = status === OrderStatus.PENDING_SHIPPING;
  const label = closing ? "关闭订单" : shipping ? "确认发货" : "确认配货";
  const inputClass =
    "mt-1 block h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 outline-none focus:border-[#ff6700]";
  return (
    <>
      <Button
        size={compact ? "small" : "default"}
        type="button"
        className={compact ? "w-auto rounded-md px-3" : "w-auto rounded-lg px-4"}
        onClick={() => {
          setError("");
          setCompany("");
          setTracking("");
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Popup
        open={open}
        title={label}
        width={440}
        confirmLoading={pending}
        maskClosable={!pending}
        closable={!pending}
        onCancel={() => setOpen(false)}
        footer={
          <div className="flex justify-center gap-3">
            <Button type="button" gray outlined disabled={pending} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              loading={pending}
              onClick={() => {
                if (
                  shipping &&
                  (!company.trim() || !/^[a-zA-Z0-9-]{3,100}$/.test(tracking.trim()))
                ) {
                  setError("请填写快递公司及有效运单号");
                  return;
                }
                setError("");
                startTransition(async () => {
                  try {
                    const result = closing
                      ? await closeUnpaidOrder(id)
                      : await completeFulfillment(
                          shipping
                            ? { id, action: "ship", company, tracking }
                            : { id, action: "pack" },
                        );
                    if (!result.ok) setError(result.error);
                    else setOpen(false);
                  } catch {
                    setError("未能确认结果，请刷新后核对订单状态");
                  }
                });
              }}
            >
              {label}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-sm text-neutral-700">
          <p className="break-all">订单：{number}</p>
          {closing ? (
            <p>仅关闭尚未支付的订单。确认后将归还该订单预扣库存，不涉及支付退款。</p>
          ) : shipping ? (
            <>
              <p>请仅在商品已经交给承运商后确认发货。</p>
              <label className="block">
                快递公司{" "}
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  maxLength={100}
                  placeholder="例如：顺丰速运"
                  className={inputClass}
                  disabled={pending}
                />
              </label>
              <label className="block">
                快递运单号{" "}
                <input
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                  maxLength={100}
                  placeholder="输入实际运单号码"
                  className={inputClass}
                  disabled={pending}
                />
              </label>
              <p className="text-xs text-neutral-500">
                确认后订单进入待收货状态，不会自动向快递公司下单。
              </p>
            </>
          ) : (
            <p>确认订单商品已全部配齐并核对无误？订单将进入待出库状态。</p>
          )}
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
        </div>
      </Popup>
    </>
  );
}
