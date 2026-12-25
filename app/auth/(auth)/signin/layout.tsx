import { getAdminT } from "@/i18n/admin/server";
import { PropsWithChildren, Suspense } from "react";
import OtherWays from "./other-ways";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("auth.title") };
}

export default function SignInLayout({ children }: PropsWithChildren) {
  return (
    <>
      {children}
      <Suspense>
        <OtherWays />
      </Suspense>
    </>
  );
}
