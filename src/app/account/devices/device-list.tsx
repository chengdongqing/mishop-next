"use client";
import "@ant-design/v5-patch-for-react-19";
import { Button, ConfigProvider, Modal, Tag, theme } from "antd";
import { ComputerDesktopIcon, DevicePhoneMobileIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale } from "next-intl";
import Link from "next/link";
import { useShopT } from "@/i18n/shop/client";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import type { listTrackedSessions } from "@/modules/auth/device-sessions";
import { revokeDevice } from "./actions";

type Row = Awaited<ReturnType<typeof listTrackedSessions>>["rows"][number];
function Confirmation({ cancel }: { cancel: () => void }) {
  const t = useShopT(),
    { pending } = useFormStatus();
  return (
    <>
      <Button onClick={cancel} disabled={pending}>
        {t("shopHome.cancel")}
      </Button>
      <Button type="primary" danger htmlType="submit" loading={pending}>
        {t("shopHome.endDeviceSession")}
      </Button>
    </>
  );
}
export default function DeviceList({
  current,
  available,
  rows,
  result,
}: {
  current: string | null;
  available: boolean;
  rows: Row[];
  result?: string;
}) {
  const t = useShopT(),
    locale = useLocale();
  const dark = useResolvedAdminAppearance() === "dark";
  const [chosen, setChosen] = useState<Row | null>(null);
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  const names = {
    password: t("shopHome.devicePasswordMethod"),
    legacy: t("shopHome.deviceLegacyMethod"),
    "email-code": t("shopHome.deviceEmailMethod"),
    "qr-mobile": t("shopHome.deviceQrMethod"),
    "oauth-handoff": t("shopHome.deviceBrowserMethod"),
    github: "GitHub",
    google: "Google",
    wechat: t("shopHome.socialWechat"),
    alipay: t("shopHome.socialAlipay"),
  };
  const sorted = [...rows].sort((a, b) => Number(b.id === current) - Number(a.id === current));
  const deviceText = (row: Row) =>
    (row.os === "Unknown" ? t("shopHome.unknownDevice") : row.os) +
    " · " +
    (row.browser === "Unknown" ? t("shopHome.unknownBrowser") : row.browser);
  return (
    <ConfigProvider
      direction={localeDirection(parseLocale(locale))}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: "#be4900" },
      }}
    >
      <section className="space-y-5 px-4 pb-6 sm:px-8">
        <Link href="/account" className="text-sm text-[var(--action-text)]">
          {t("shopHome.backToSecurity")}
        </Link>
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {t("shopHome.deviceManagementHelp")} {t("shopHome.deviceExpiryHelp")}
        </p>
        {result === "revoked" && (
          <p role="status" className="text-sm">
            {t("shopHome.deviceRevoked")}
          </p>
        )}
        {result === "failed" && (
          <p role="alert" className="text-sm">
            {t("shopHome.deviceRevokeFailed")}
          </p>
        )}
        {!available ? (
          <p role="status" className="text-sm">
            {t("shopHome.deviceUnavailable")}
          </p>
        ) : (
          <>
            {!current && (
              <div className="rounded-md border border-[var(--color-border)] p-4">
                <strong>{t("shopHome.currentDevice")}</strong>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {t("shopHome.deviceLegacyHelp")}
                </p>
              </div>
            )}
            {sorted.length === 0 && (
              <p className="text-sm text-[var(--color-text-secondary)]">
                {t("shopHome.noTrackedDevices")}
              </p>
            )}
            <ul className="divide-y divide-[var(--color-border)]">
              {sorted.map((row) => {
                const Icon =
                  row.os === "Android" || row.os === "iOS"
                    ? DevicePhoneMobileIcon
                    : ComputerDesktopIcon;
                return (
                  <li
                    key={row.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:justify-between sm:items-center"
                  >
                    <div className="flex min-w-0 gap-3">
                      <Icon aria-hidden="true" className="size-8 shrink-0" />
                      <div className="min-w-0 space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium" dir="auto">
                            {deviceText(row)}
                          </span>
                          {row.id === current && (
                            <Tag color="success">{t("shopHome.currentDevice")}</Tag>
                          )}
                        </div>
                        <p className="text-[var(--color-text-secondary)]">
                          {t("shopHome.deviceSignInMethod")}:{" "}
                          {names[row.method as keyof typeof names] ?? t("shopHome.unknownDevice")}
                        </p>
                        <p className="text-[var(--color-text-secondary)]">
                          {t("shopHome.deviceSignedInAt")}:{" "}
                          <time dateTime={row.loginAt}>
                            {format.format(new Date(row.loginAt))} UTC
                          </time>
                        </p>
                        <p className="text-[var(--color-text-secondary)]">
                          {t("shopHome.deviceLastActive")}:{" "}
                          <time dateTime={row.lastActivityAt}>
                            {format.format(new Date(row.lastActivityAt))} UTC
                          </time>
                        </p>
                        <p className="text-[var(--color-text-secondary)]">
                          {t("shopHome.deviceExpires")}:{" "}
                          <time dateTime={row.expiresAt}>
                            {format.format(new Date(row.expiresAt))} UTC
                          </time>
                        </p>
                      </div>
                    </div>
                    <Button
                      className="self-start sm:self-center"
                      danger
                      onClick={() => setChosen(row)}
                    >
                      {t("shopHome.endDeviceSession")}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <Modal
          title={t("shopHome.endDeviceSession")}
          centered
          open={chosen !== null}
          onCancel={() => setChosen(null)}
          footer={null}
          destroyOnHidden
        >
          {chosen && (
            <>
              <p className="my-3">
                {t(
                  chosen.id === current
                    ? "shopHome.endCurrentDeviceConfirm"
                    : "shopHome.endOtherDeviceConfirm",
                )}
              </p>
              <p className="my-2 text-sm" dir="auto">
                {deviceText(chosen)}
              </p>
              <form action={revokeDevice} className="flex flex-wrap justify-end gap-2">
                <input type="hidden" name="device" value={chosen.id} />
                <Confirmation cancel={() => setChosen(null)} />
              </form>
            </>
          )}
        </Modal>
      </section>
    </ConfigProvider>
  );
}
