"use client";
import "@ant-design/v5-patch-for-react-19";
import { Button, ConfigProvider, Modal, theme } from "antd";
import { useLocale } from "next-intl";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { WeChatIcon, AlipayIcon } from "@/app/auth/(auth)/signin/icons";
import { GithubOutlined, GoogleOutlined } from "@ant-design/icons";
import { useFormStatus } from "react-dom";
import { useShopT } from "@/i18n/shop/client";
import { useState } from "react";
import { startSocialLink } from "./social-link-action";
import type { socialLinkStatus } from "@/modules/auth/social-link-repository";

type Links = Awaited<ReturnType<typeof socialLinkStatus>>;
const messages = {
  bound: "shopHome.socialBound",
  unbound: "shopHome.socialUnboundCurrent",
  conflict: "shopHome.socialConflict",
  last_method: "shopHome.socialLastMethod",
  failed: "shopHome.socialFailed",
} as const;
function Confirm({
  label,
  danger,
  cancel,
  onCancel,
}: {
  label: string;
  danger: boolean;
  cancel: string;
  onCancel: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <>
      <Button onClick={onCancel} disabled={pending}>
        {cancel}
      </Button>
      <Button type="primary" danger={danger} htmlType="submit" loading={pending}>
        {label}
      </Button>
    </>
  );
}
export default function SocialLinks({ links, result }: { links: Links; result?: string }) {
  const t = useShopT();
  const names = {
    github: "GitHub",
    google: "Google",
    wechat: t("shopHome.socialWechat"),
    alipay: t("shopHome.socialAlipay"),
  };
  const [chosen, setChosen] = useState<Links[number] | null>(null);
  const dark = useResolvedAdminAppearance() === "dark";
  const direction = localeDirection(parseLocale(useLocale()));
  const status =
    result && Object.hasOwn(messages, result) ? messages[result as keyof typeof messages] : null;
  return (
    <ConfigProvider
      direction={direction}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: "#be4900" },
      }}
    >
      <section className="px-10 pb-5">
        <h3 className="text-base font-semibold">{t("shopHome.thirdPartyAccount")}</h3>
        {status && (
          <p role="status" className="mt-2 text-sm text-[var(--color-text-primary)]">
            {t(status)}
          </p>
        )}
        <ul className="mt-2 divide-y divide-[var(--color-border)]">
          {links.map(({ provider, linked, configured }) => {
            const label = names[provider];
            const buttonText = t(
              linked ? "shopHome.socialUnbindAction" : "shopHome.socialBindAction",
            );
            return (
              <li key={provider} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex items-center gap-3">
                  {provider === "github" ? (
                    <GithubOutlined aria-hidden="true" />
                  ) : provider === "google" ? (
                    <GoogleOutlined aria-hidden="true" />
                  ) : provider === "wechat" ? (
                    <WeChatIcon aria-hidden="true" className="size-5" />
                  ) : (
                    <AlipayIcon aria-hidden="true" className="size-5" />
                  )}
                  <span dir="auto">{label}</span>
                  {linked ? (
                    <span
                      role="img"
                      aria-label={t("shopHome.socialLinked")}
                      title={t("shopHome.socialLinked")}
                      className="inline-block size-2 shrink-0 rounded-full bg-[var(--color-success)]"
                    />
                  ) : (
                    <span className="sr-only">{t("shopHome.unbound")}</span>
                  )}
                </span>
                <Button
                  aria-label={`${label} ${configured || linked ? buttonText : t("shopHome.socialUnavailable")}`}
                  disabled={!configured && !linked}
                  danger={linked}
                  onClick={() => setChosen({ provider, linked, configured })}
                >
                  {configured || linked ? buttonText : t("shopHome.socialUnavailable")}
                </Button>
              </li>
            );
          })}
        </ul>
        <Modal
          title={
            chosen
              ? names[chosen.provider] +
                " · " +
                t(chosen.linked ? "shopHome.socialUnbindAction" : "shopHome.socialBindAction")
              : undefined
          }
          open={chosen !== null}
          onCancel={() => setChosen(null)}
          footer={null}
          destroyOnHidden
          centered
        >
          {chosen && (
            <>
              <p className="my-3">
                {t(chosen.linked ? "shopHome.socialUnbindWarning" : "shopHome.socialBindWarning")}
              </p>
              <form action={startSocialLink} className="flex justify-end gap-3">
                <input type="hidden" name="provider" value={chosen.provider} />
                <input type="hidden" name="action" value={chosen.linked ? "unbind" : "bind"} />
                <Confirm
                  label={t(
                    chosen.linked ? "shopHome.socialUnbindAction" : "shopHome.socialBindAction",
                  )}
                  danger={chosen.linked}
                  cancel={t("shopHome.cancel")}
                  onCancel={() => setChosen(null)}
                />
              </form>
            </>
          )}
        </Modal>
      </section>
    </ConfigProvider>
  );
}
