"use client";

import "@ant-design/v5-patch-for-react-19";
import { Alert, ConfigProvider, Modal, QRCode, theme } from "antd";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import enUS from "antd/locale/en_US";
import arEG from "antd/locale/ar_EG";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useLocale } from "next-intl";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useShopT } from "@/i18n/shop/client";
import {
  checkOrderPayment,
  startOrderPayment,
  simulateLocalOrderPayment,
} from "@/services/payments";
import type { PaymentPresentation, PaymentProvider } from "@/modules/payments/protocol";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Button from "@/components/ui/button";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

const supportedProviders: readonly PaymentProvider[] = ["wechat_pay", "alipay"];

export default function PaymentMethods({
  id,
  providers,
  simulationEnabled = false,
}: {
  id: number;
  providers: PaymentProvider[];
  simulationEnabled?: boolean;
}) {
  const t = useShopT(),
    router = useRouter();
  const locale = parseLocale(useLocale());
  const dark = useResolvedAdminAppearance() === "dark";
  const [dialogProvider, setDialogProvider] = useState<PaymentProvider | null>(null);
  const [attemptProvider, setAttemptProvider] = useState<PaymentProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [notice, setNotice] = useState("");
  const [expiredCode, setExpiredCode] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<{
    provider: PaymentProvider;
    value: PaymentPresentation;
    expiresAt: string;
  } | null>(null);
  const checking = useRef(false),
    starting = useRef(false);
  const refresh = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const result = await checkOrderPayment(id);
      if (!result.ok) {
        setNotice(t("shop.paymentCheckLater"));
        return;
      }
      if (
        result.data.status === "paid" ||
        (simulationEnabled && result.data.status === "simulated")
      ) {
        setProcessing(false);
        router.replace("/orders/pay/success/" + id);
      } else if (result.data.status === "closed") {
        setProcessing(false);
        setPresentation(null);
        router.replace("/orders/" + id);
      } else if (result.data.status === "review") {
        setProcessing(false);
        setPresentation(null);
        setNotice(t("shop.paymentReview"));
      } else if (result.data.status === "unavailable") {
        setProcessing(false);
        setNotice(t("shop.paymentUnavailable"));
      } else setNotice(t("shop.paymentWaiting"));
    } catch {
      setNotice(t("shop.paymentCheckLater"));
    } finally {
      checking.current = false;
    }
  }, [id, router, simulationEnabled, t]);
  // The push contains only an account-scoped invalidation. The authenticated,
  // existing payment check is the sole authority on paid/closed/review state.
  useRealtimeInvalidation("payment", refresh, {
    enabled: processing,
    fallbackMs: 8000,
    connectedMs: 30000,
  });

  async function choose(provider: PaymentProvider) {
    if (starting.current) return;
    setDialogProvider(provider);
    if (presentation?.provider === provider || (processing && attemptProvider === provider)) return;
    if (processing || presentation) {
      setNotice(t("shop.paymentLocked"));
      return;
    }
    starting.current = true;
    setAttemptProvider(provider);
    setBusy(true);
    setNotice("");
    try {
      const result = await startOrderPayment({ orderId: id, provider });
      if (!result.ok) {
        setNotice(
          result.error === "payment_channel_locked"
            ? t("shop.paymentLocked")
            : result.error === "payment_unavailable" && !providers.includes(provider)
              ? t("shop.paymentNotConfigured")
              : t("shop.paymentUnavailable"),
        );
        if (
          result.error === "payment_processing" ||
          result.error === "payment_creation_unconfirmed" ||
          result.error === "payment_provider_unavailable"
        )
          setProcessing(true);
        return;
      }
      setPresentation({
        provider,
        value: result.data.presentation,
        expiresAt: result.data.expiresAt,
      });
      setProcessing(true);
      setNotice(t("shop.paymentWaiting"));
    } catch {
      setNotice(t("shop.paymentCheckLater"));
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!presentation || presentation.value.kind !== "qr") return;
    const remainingMs = Math.max(0, Date.parse(presentation.expiresAt) - Date.now());
    const timer = window.setTimeout(() => setExpiredCode(presentation.expiresAt), remainingMs);
    return () => window.clearTimeout(timer);
  }, [presentation]);
  const dialogPresentation = presentation?.provider === dialogProvider ? presentation : null;
  const liveQr = dialogPresentation?.value.kind === "qr";
  // An unavailable code is a decorative, non-payable local QR pattern, never a payment URI.
  const qrReady = liveQr && !!dialogPresentation && expiredCode !== dialogPresentation.expiresAt;
  const dialogError = !!notice && notice !== t("shop.paymentWaiting");
  const close = () => {
    if (!starting.current) setDialogProvider(null);
  };
  async function simulate() {
    if (!simulationEnabled || !dialogProvider || processing || presentation || starting.current)
      return;
    starting.current = true;
    setBusy(true);
    try {
      const result = await simulateLocalOrderPayment({ orderId: id, provider: dialogProvider });
      if (result.ok && result.data.status === "simulated") {
        setDialogProvider(null);
        router.replace("/orders/pay/success/" + id);
      } else setNotice(t("shop.paymentSimulationFailed"));
    } catch {
      setNotice(t("shop.paymentSimulationFailed"));
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }
  const retry = () => {
    if (!dialogProvider) return;
    if (processing || dialogPresentation) void refresh();
    else void choose(dialogProvider);
  };
  return (
    <section className="shop-panel p-5 text-[var(--color-text-primary)] sm:p-8">
      <h2 className="shop-section-heading">{t("shop.paymentChoose")}</h2>
      <div className="border-primary my-5 border-t" />
      <ul className="flex flex-wrap gap-3">
        {supportedProviders.map((provider) => (
          <li key={provider}>
            <Button
              outlined
              className="w-auto min-w-[132px] px-6"
              disabled={busy || ((processing || !!presentation) && attemptProvider !== provider)}
              onClick={() => void choose(provider)}
            >
              {t(`order.payment.${provider}`)}
            </Button>
          </li>
        ))}
      </ul>
      {!dialogProvider && processing && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm text-[var(--color-text-secondary)]">
            {notice}
          </p>
          <Button outlined gray size="small" className="w-auto px-4" onClick={() => void refresh()}>
            {t("shop.paymentRefresh")}
          </Button>
        </div>
      )}
      <ConfigProvider
        locale={locale === "zh-TW" ? zhTW : locale === "en" ? enUS : locale === "ar" ? arEG : zhCN}
        direction={localeDirection(locale)}
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: "#be4900",
            colorText: dark ? "#f1f1f1" : "#333",
            colorTextSecondary: dark ? "#d4d4d4" : "#616161",
            colorBgElevated: dark ? "#141414" : "#fff",
            colorBorder: dark ? "#494949" : "#e0e0e0",
            borderRadius: 8,
            borderRadiusLG: 16,
          },
          components: { Modal: { titleFontSize: 18 } },
        }}
      >
        <Modal
          open={!!dialogProvider}
          title={
            dialogProvider
              ? t(
                  dialogProvider === "wechat_pay"
                    ? "shop.wechatPaymentTitle"
                    : "shop.alipayPaymentTitle",
                )
              : t("shop.paymentChoose")
          }
          centered
          width={440}
          getContainer={() =>
            document.querySelector<HTMLElement>(".storefront:not([data-admin-layout])") ??
            document.body
          }
          styles={{
            content: {
              border: "1px solid var(--color-border)",
              boxShadow: "0 24px 72px rgb(0 0 0 / 22%)",
            },
          }}
          closable={!busy}
          keyboard={!busy}
          maskClosable={!busy}
          onCancel={close}
          destroyOnHidden
          focusTriggerAfterClose
          footer={
            <div className="flex justify-end gap-2">
              {(processing || !!dialogPresentation) && (
                <Button
                  outlined
                  gray
                  className="w-auto px-4"
                  disabled={busy}
                  onClick={() => void refresh()}
                >
                  {t("shop.paymentRefresh")}
                </Button>
              )}
              {simulationEnabled && dialogProvider && !processing && !presentation && (
                <Button className="w-auto px-4" loading={busy} onClick={() => void simulate()}>
                  {t("shop.paymentSimulateButton")}
                </Button>
              )}
              <Button outlined gray className="w-auto px-4" disabled={busy} onClick={close}>
                {t("shop.close")}
              </Button>
            </div>
          }
        >
          <div className="space-y-4 py-2 text-center">
            {dialogPresentation?.value.kind === "redirect" ? (
              <a
                href={dialogPresentation.value.value}
                className="inline-block rounded-lg bg-[var(--action-bg)] px-5 py-3 font-medium text-[var(--action-on-bg)] transition-colors hover:bg-[var(--action-hover)]"
                rel="noreferrer"
              >
                {t("shop.paymentOpenCashier")}
              </a>
            ) : (
              <div className="mx-auto w-fit max-w-full">
                <div className="relative inline-block overflow-hidden rounded-lg bg-white p-3">
                  {qrReady && dialogPresentation ? (
                    <div role="img" aria-label={t("shop.qrCode")}>
                      <QRCode
                        type="svg"
                        value={dialogPresentation.value.value}
                        size={240}
                        color="#111111"
                        bgColor="#ffffff"
                        bordered={false}
                      />
                    </div>
                  ) : (
                    <>
                      <div aria-hidden="true" className="opacity-25">
                        <QRCode
                          type="svg"
                          value="MiShop preview - NOT PAYABLE"
                          size={240}
                          color="#111111"
                          bgColor="#ffffff"
                          bordered={false}
                        />
                      </div>
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/75 p-4 text-[#333]">
                        <span className="text-sm font-medium">
                          {busy ? t("shop.paymentGenerating") : t("shop.paymentCodeUnavailable")}
                        </span>
                        <Button loading={busy} className="w-auto px-4" size="small" onClick={retry}>
                          {!busy && (
                            <ArrowPathIcon className="me-1.5 inline size-4" aria-hidden="true" />
                          )}
                          {t("shop.refreshPaymentCode")}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                {qrReady && dialogProvider && (
                  <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
                    {t("shop.paymentScan", { method: t(`order.payment.${dialogProvider}`) })}
                  </p>
                )}
              </div>
            )}
            {simulationEnabled && !dialogPresentation && !processing && (
              <p className="text-xs text-[var(--color-text-muted)]">
                {t("shop.paymentSimulationHint")}
              </p>
            )}
            {notice && (
              <Alert
                showIcon
                type={dialogError ? "error" : "info"}
                message={notice}
                className="text-start"
              />
            )}
            {(dialogPresentation || processing) && (
              <p className="text-xs text-[var(--color-text-secondary)]">
                {t("shop.paymentVerifiedOnly")}
              </p>
            )}
          </div>
        </Modal>
      </ConfigProvider>
    </section>
  );
}
