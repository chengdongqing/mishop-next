import LegalDocument, { legalMetadata } from "../document";
type Props = { searchParams: Promise<{ lang?: string | string[] }> };
export const generateMetadata = async ({ searchParams }: Props) =>
  legalMetadata("terms", (await searchParams).lang);
export default async function TermsPage({ searchParams }: Props) {
  return <LegalDocument kind="terms" locale={(await searchParams).lang} />;
}
