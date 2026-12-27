"use client";
import { useShopT } from "@/i18n/shop/client";

import "@ant-design/v5-patch-for-react-19";
import { Alert, ConfigProvider, Modal, theme } from "antd";
import { useLocale } from "next-intl";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { deleteUser } from "@/services/users";
import { ChevronRightIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function Privacy({ action }: { action?: "delete" }) {
  const t = useShopT();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const dark = useResolvedAdminAppearance() === "dark";
  const direction = localeDirection(parseLocale(useLocale()));

  function openDelete() {
    setError("");
    setDeleting(true);
  }

  useEffect(() => {
    if (action === "delete") openDelete();
  }, [action]);

  return (
    <ul>
      <ConfigProvider
        direction={direction}
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: { colorPrimary: "#be4900", borderRadius: 8, borderRadiusLG: 16 },
        }}
      >
        <Modal
          title={t("shopHome.deleteAccount")}
          open={deleting}
          centered
          width={480}
          destroyOnHidden
          maskClosable={false}
          keyboard={!pending}
          closable={!pending}
          confirmLoading={pending}
          okText={t("shopHome.deleteAccount")}
          cancelText={t("shopHome.cancel")}
          okButtonProps={{ danger: true }}
          cancelButtonProps={{ disabled: pending }}
          onCancel={() => {
            if (!pending) setDeleting(false);
          }}
          onOk={() => {
            if (pending) return;
            setError("");
            startTransition(async () => {
              try {
                const res = await deleteUser();
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                setDeleting(false);
                router.replace("/auth/signin");
              } catch {
                setError(t("shopHome.actionUnconfirmed"));
              }
            });
          }}
        >
          <p className="my-3 text-base font-medium">{t("shopHome.deleteAccountAsk")}</p>
          <Alert type="warning" showIcon message={t("shopHome.deleteAccountPermanent")} />
          {error && <Alert className="mt-3" type="error" showIcon message={error} />}
        </Modal>
      </ConfigProvider>
      <PrivacyItem
        icon={"/account/privacy/data.png"}
        label={t("shopHome.manageData")}
        description={t("shopHome.manageDataDescription")}
      />
      <PrivacyItem
        icon={"/account/privacy/logoff.png"}
        label={t("shopHome.deleteAccount")}
        description={t("shopHome.deleteAccountDescription")}
        onClick={openDelete}
      />
      <PrivacyItem
        icon={"/account/privacy/revoke.png"}
        label={t("shopHome.withdrawPrivacy")}
        description={t("shopHome.withdrawPrivacyDescription")}
      />
      <PrivacyItem
        icon={"/account/privacy/download.png"}
        label={t("shopHome.downloadAccount")}
        description={t("shopHome.downloadAccountDescription")}
      />
    </ul>
  );
}

function PrivacyItem({
  icon,
  label,
  description,
  onClick,
}: {
  icon: string;
  label: string;
  description: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="flex gap-x-2.5">
        <Image src={icon} alt="" width={30} height={30} unoptimized className="size-[30]" />
        <span className="text-start">
          <span className="mb-1 block text-base text-[var(--color-text-secondary)]">{label}</span>
          <span className="block text-[var(--color-text-secondary)]">{description}</span>
        </span>
      </span>
      {onClick && (
        <ChevronRightIcon aria-hidden="true" className="w-6 text-[silver] rtl:rotate-180" />
      )}
    </>
  );
  const row = "flex w-full items-center justify-between text-start";
  return (
    <li className="m-[48_40]">
      {onClick ? (
        <button type="button" className={clsx(row, "cursor-pointer")} onClick={onClick}>
          {content}
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  );
}
