"use client";
import { FormInput } from "@/components/ui/form-fields";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import AdminMoreActions from "@/components/admin/more-actions";
import { ArchiveBoxIcon, TruckIcon, XMarkIcon } from "@heroicons/react/24/outline";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton } from "antd";
import { OrderStatus } from "@/enums/order";
import { completeFulfillment, closeUnpaidOrder } from "./actions";
import { useAdminT } from "@/i18n/admin/client";
import { orderError } from "./error-message";
import Link from "next/link";

export default function FulfillmentButton({
  id,
  number,
  status,
  compact = false,
  simulation = false,
}: {
  id: number;
  number: string;
  status: OrderStatus;
  compact?: boolean;
  simulation?: boolean;
}) {
  const t = useAdminT();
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
  const label = closing
    ? t("order.close")
    : simulation
      ? t(shipping ? "order.simulateShip" : "order.simulatePack")
      : shipping
        ? t("order.ship")
        : t("order.pack");
  const inputClass =
    "mt-1 block h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 outline-none focus:border-[#ff6700]";
  const openConfirmation = () => {
    setError("");
    setCompany("");
    setTracking("");
    setOpen(true);
  };
  const Icon = closing ? XMarkIcon : shipping ? TruckIcon : ArchiveBoxIcon;
  return (
    <>
      {compact ? (
        <AdminMoreActions
          items={[
            {
              key: "fulfill",
              label,
              danger: closing,
              icon: <Icon className="size-4" aria-hidden="true" />,
              onClick: openConfirmation,
            },
          ]}
        />
      ) : (
        <Button
          size="default"
          type="button"
          className="w-auto rounded-lg px-4"
          onClick={openConfirmation}
        >
          {label}
        </Button>
      )}
      <AdminModal
        open={open}
        title={label}
        width={440}
        confirmLoading={pending}
        maskClosable={!pending}
        closable={!pending}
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
              danger={closing}
              htmlType="button"
              loading={pending}
              onClick={() => {
                if (
                  shipping &&
                  (!company.trim() || !/^[a-zA-Z0-9-]{3,100}$/.test(tracking.trim()))
                ) {
                  setError(t("order.shippingInvalid"));
                  return;
                }
                setError("");
                startTransition(async () => {
                  try {
                    const result = closing
                      ? await closeUnpaidOrder(id)
                      : await completeFulfillment(
                          shipping
                            ? {
                                id,
                                action: simulation ? "simulate-ship" : "ship",
                                company,
                                tracking,
                              }
                            : { id, action: simulation ? "simulate-pack" : "pack" },
                        );
                    if (!result.ok) setError(orderError(result.error, t));
                    else setOpen(false);
                  } catch {
                    setError(t("order.shippingUnknown"));
                  }
                });
              }}
            >
              {label}
            </AntdButton>
          </div>
        }
      >
        <div className="space-y-4 text-sm text-neutral-700">
          <p className="break-all">
            {t("order.number")}：<bdi>{number}</bdi>
          </p>
          {closing ? (
            <p>{t("order.closeNote")}</p>
          ) : shipping ? (
            <>
              <p>{t(simulation ? "order.simulatedFulfillmentNote" : "order.shipNote")}</p>
              {compact && (
                <Link
                  href={`/admin/orders/${id}`}
                  className="text-sm text-[var(--action-text)] underline"
                >
                  {t("order.recipient")} · {t("order.viewDetail")}
                </Link>
              )}
              <label className="block">
                {t("order.carrier")}{" "}
                <FormInput
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  maxLength={100}
                  placeholder={t("order.carrierPlaceholder")}
                  className={inputClass}
                  disabled={pending}
                />
              </label>
              <label className="block">
                {t("order.tracking")}{" "}
                <FormInput
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                  maxLength={100}
                  placeholder={t("order.trackingPlaceholder")}
                  className={inputClass}
                  disabled={pending}
                />
              </label>
              {!simulation && <p className="text-xs text-neutral-500">{t("order.shipAfter")}</p>}
            </>
          ) : (
            <p>{t(simulation ? "order.simulatedFulfillmentNote" : "order.packNote")}</p>
          )}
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
