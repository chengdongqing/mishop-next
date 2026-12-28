import { getAdminT } from "@/i18n/admin/server";
import { PropsWithChildren, Suspense } from "react";
import OtherWays from "./other-ways";
import QrLogin from "./qr-login";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("auth.title") };
}

export default function SignInLayout({ children }: PropsWithChildren) {
  return (
    <QrLogin>
      {children}
      <Suspense>
        <OtherWays />
      </Suspense>
    </QrLogin>
  );
}
