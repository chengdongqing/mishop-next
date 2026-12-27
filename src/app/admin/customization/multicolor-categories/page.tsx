import { getAdminT } from "@/i18n/admin/server";
import RequireCustomizationEditor from "../require-editor";
import FeaturePage from "./client";
export default function Page() {
  return (
    <RequireCustomizationEditor>
      <FeaturePage />
    </RequireCustomizationEditor>
  );
}

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("nativeLibrary.multicolorCategories") };
}
