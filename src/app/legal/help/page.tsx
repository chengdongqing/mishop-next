import LegalDocument, { legalMetadata } from "../document";
type Props = { searchParams: Promise<{ lang?: string | string[] }> };
export const generateMetadata = async ({ searchParams }: Props) =>
  legalMetadata("help", (await searchParams).lang);
export default async function HelpPage({ searchParams }: Props) {
  return <LegalDocument kind="help" locale={(await searchParams).lang} />;
}
