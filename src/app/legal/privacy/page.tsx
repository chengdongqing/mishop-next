import LegalDocument, { legalMetadata } from "../document";
type Props = { searchParams: Promise<{ lang?: string | string[] }> };
export const generateMetadata = async ({ searchParams }: Props) =>
  legalMetadata("privacy", (await searchParams).lang);
export default async function PrivacyPolicyPage({ searchParams }: Props) {
  return <LegalDocument kind="privacy" locale={(await searchParams).lang} />;
}
