import { ShieldExclamationIcon } from "@heroicons/react/24/outline";
import { getAdminT } from "@/i18n/admin/server";
import HttpStatusPage from "@/components/layout/http-status-page";

export default async function Forbidden() {
  const t = await getAdminT();
  return (
    <HttpStatusPage
      code={403}
      label="ACCESS DENIED"
      icon={<ShieldExclamationIcon className="size-8" aria-hidden="true" />}
      title={t("common.accessDenied")}
      description={t("common.accessDeniedDescription")}
      secondary={{ href: "/", label: t("common.backStore") }}
      primary={{ href: "/account", label: t("header.account") }}
    />
  );
}
