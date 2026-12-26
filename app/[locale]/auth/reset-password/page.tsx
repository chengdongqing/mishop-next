import { setRequestLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/locales";
type Params = { locale: string };
import FormPage, { generateMetadata as sharedMetadata } from "@/app/auth/reset-password/page";
export async function generateMetadata({ params }: { params: Promise<Params> }) {
  setRequestLocale(parseLocale((await params).locale));
  return sharedMetadata();
}
export default async function Page({ params }: { params: Promise<Params> }) {
  setRequestLocale(parseLocale((await params).locale));
  return <FormPage />;
}
