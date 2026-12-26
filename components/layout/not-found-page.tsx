import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { getAdminT } from "@/i18n/admin/server";
import HttpStatusPage from "@/components/layout/http-status-page";

export default async function NotFound() {
  const t = await getAdminT();
  return (
    <HttpStatusPage
      code={404}
      label="NOT FOUND"
      icon={<MagnifyingGlassIcon className="size-8" aria-hidden="true" />}
      title={t("common.pageNotFound")}
      description={t("common.pageNotFoundDescription")}
      secondary={{ href: "/search", label: t("common.browseProducts") }}
      primary={{ href: "/", label: t("common.backStore") }}
    />
  );
}
