import RequireCustomizationEditor from "../require-editor";
import MaterialCategories from "./client";
import { getAdminT } from "@/i18n/admin/server";
export default function Page() {
  return (
    <RequireCustomizationEditor>
      <MaterialCategories />
    </RequireCustomizationEditor>
  );
}
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("nativeLibrary.materialCategories") };
}
