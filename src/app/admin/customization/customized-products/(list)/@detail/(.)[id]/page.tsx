import { normalizeInterceptedId } from "@/lib/intercepted-detail";
import Page, { generateMetadata as detailMetadata } from "../../../[id]/page";
import NewPage, { generateMetadata as newMetadata } from "../../../new/page";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
};
// A retained list's dynamic interception can precede the static /new rewrite
// in Next development. Route the explicit reserved action before numeric IDs.
function isNew(id: string) {
  return /^(?:\(\.\))*new$/.test(id);
}
export async function generateMetadata({ params }: Props) {
  return isNew((await params).id) ? newMetadata() : detailMetadata();
}
export default async function InterceptedProductPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (isNew(id)) return <NewPage searchParams={searchParams} />;
  return <Page params={Promise.resolve({ id: normalizeInterceptedId(id) })} />;
}
