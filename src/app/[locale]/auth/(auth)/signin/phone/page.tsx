import { parseLocale } from "@/i18n/locales";
type Params = { locale: string };
import { redirect } from "next/navigation";
export default async function Page({ params }: { params: Promise<Params> }) {
  redirect("/" + parseLocale((await params).locale) + "/auth/signin/email");
}
