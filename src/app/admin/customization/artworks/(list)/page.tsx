import { getAdminT } from "@/i18n/admin/server";
import FeaturePage from "../client";
export default function Page() {
  return <FeaturePage />;
}

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("nativeLibrary.designLibrary") };
}
