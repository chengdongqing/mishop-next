"use client";
import { useShopT } from "@/i18n/shop/client";

import popup from "@/components/ui/popup";
import toast from "@/components/ui/toast";
import { deleteUser } from "@/services/users";
import { ChevronRightIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import Image from "next/image";
import { useEffect } from "react";

export default function Privacy({ action }: { action?: "delete" }) {
  const t = useShopT();
  useEffect(() => {
    if (action === "delete") {
      handleDeleteAccount();
    }
  }, [action, t]);

  function handleDeleteAccount() {
    popup.confirm(
      <>
        {t("shopHome.deleteAccountAsk")}
        <br />
        <span className={"text-sm text-[var(--color-error)]"}>
          {t("shopHome.deleteAccountPermanent")}
        </span>
      </>,
      {
        async onOk() {
          const res = await deleteUser();
          if (!res.ok) {
            toast.warning(res.error);
          }
        },
      },
    );
  }

  return (
    <ul>
      <PrivacyItem
        icon={"/account/privacy/data.png"}
        label={t("shopHome.manageData")}
        description={t("shopHome.manageDataDescription")}
      />
      <PrivacyItem
        icon={"/account/privacy/logoff.png"}
        label={t("shopHome.deleteAccount")}
        description={t("shopHome.deleteAccountDescription")}
        onClick={handleDeleteAccount}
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
