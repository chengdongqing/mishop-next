"use client";
import { useAdminT } from "@/i18n/admin/client";

export default function Agreement() {
  const t = useAdminT();
  return (
    <span className={"text-[rgba(0,0,0,.6)] dark:text-[hsla(0,0%,100%,.5)]"}>
      {t("auth.agreement")}
      <a
        href={"https://cn.account.xiaomi.com/about/protocol/agreement?_locale=zh_CN"}
        target={"_blank"}
        rel={"noopener noreferrer"}
        className={
          "hover:text-primary text-[rgba(0,0,0,.8)] duration-200 dark:text-[hsla(0,0%,100%,.8)]"
        }
        onClick={(e) => e.stopPropagation()}
      >
        {t("auth.terms")}
      </a>
      {t("auth.and")}
      <a
        href={"https://cn.account.xiaomi.com/about/protocol/privacy?_locale=zh_CN"}
        target={"_blank"}
        rel={"noopener noreferrer"}
        className={
          "hover:text-primary text-[rgba(0,0,0,.8)] duration-200 dark:text-[hsla(0,0%,100%,.8)]"
        }
        onClick={(e) => e.stopPropagation()}
      >
        {t("auth.privacy")}
      </a>
    </span>
  );
}
