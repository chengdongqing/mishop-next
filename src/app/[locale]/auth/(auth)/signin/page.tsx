import { setRequestLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/locales";
type Params = { locale: string };
import FormPage from "@/app/auth/(auth)/signin/(password)/page";
export default async function Page({ params }: { params: Promise<Params> }) {
  setRequestLocale(parseLocale((await params).locale));
  return <FormPage />;
}
