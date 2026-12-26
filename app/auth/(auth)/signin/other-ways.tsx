import { Suspense } from "react";
import { getAdminT } from "@/i18n/admin/server";
import { OAuthError } from "./github-login";
import OAuthOptions from "./oauth-options";
export default async function OtherWays() {
  const t = await getAdminT();
  return (
    <div className="mt-2.5">
      <h4 className="text-center text-base leading-[40px] text-[var(--color-text-secondary)]">
        {t("auth.other")}
      </h4>
      <div className="mt-2.5 flex justify-center">
        <OAuthOptions />
      </div>
      <Suspense>
        <OAuthError />
      </Suspense>
    </div>
  );
}
