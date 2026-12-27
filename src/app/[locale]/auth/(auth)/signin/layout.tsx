import { setRequestLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/locales";
type Params = { locale: string };
import SharedLayout, { generateMetadata as sharedMetadata } from "@/app/auth/(auth)/signin/layout";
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
  return <SharedLayout>{children}</SharedLayout>;
}
