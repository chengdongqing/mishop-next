import { setRequestLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/locales";
type Params = { locale: string };
import { Suspense } from "react";
import SharedLayout, { generateMetadata as sharedMetadata } from "@/app/auth/(auth)/layout";
import { AdminAppearanceController } from "@/components/layout/admin-appearance";
export const viewport = { width: "device-width", initialScale: 1 };
export const revalidate = false;
export const dynamic = "error";
export async function generateMetadata({ params }: { params: Promise<Params> }) {
  setRequestLocale(parseLocale((await params).locale));
  return sharedMetadata();
}
export default async function Layout({
  params,
  children,
}: {
  params: Promise<Params>;
  children: React.ReactNode;
}) {
  setRequestLocale(parseLocale((await params).locale));
  return (
    <>
      <Suspense>
        <AdminAppearanceController />
      </Suspense>
      <SharedLayout staticRoute>{children}</SharedLayout>
    </>
  );
}
