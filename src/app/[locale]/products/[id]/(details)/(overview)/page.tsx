import { loadPublicProduct, publicProductMetadata, type Props } from "../../_public";
import { registeredProductParams } from "@/modules/storefront/public-routes";
import Template from "../xiaomi-13-ultra";
// A committed catalog/review mutation invalidates this route; no clock-based expiry.
export const revalidate = false;
export const dynamicParams = true;
export async function generateStaticParams() {
  return registeredProductParams();
}
export function generateMetadata({ params }: Props) {
  return publicProductMetadata(params, "overview");
}
export default async function Page({ params }: Props) {
  await loadPublicProduct(params, true);
  return <Template />;
}
