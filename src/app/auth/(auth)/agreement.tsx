"use client";
import { PublicAnchor } from "@/contexts/public-route-locale";
import { useAdminT } from "@/i18n/admin/client";

export default function Agreement() {
  const t = useAdminT();
  return (
    <span className={"text-[rgba(0,0,0,.6)] dark:text-[hsla(0,0%,100%,.5)]"}>
      {t("auth.agreement")}
      <PublicAnchor
        href={"/legal/terms"}
        target={"_blank"}
        rel={"noopener noreferrer"}
        className={
          "hover:text-primary text-[rgba(0,0,0,.8)] duration-200 dark:text-[hsla(0,0%,100%,.8)]"
        }
        onClick={(e) => e.stopPropagation()}
      >
        {t("auth.terms")}
      </PublicAnchor>
      {t("auth.and")}
      <PublicAnchor
        href={"/legal/privacy"}
        target={"_blank"}
        rel={"noopener noreferrer"}
        className={
          "hover:text-primary text-[rgba(0,0,0,.8)] duration-200 dark:text-[hsla(0,0%,100%,.8)]"
        }
        onClick={(e) => e.stopPropagation()}
      >
        {t("auth.privacy")}
      </PublicAnchor>
    </span>
  );
}
