import type { ReactNode } from "react";
import RequireCustomizationEditor from "../../require-editor";
import EditorFrame from "../../editor-frame";
import { getAdminT } from "@/i18n/admin/server";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("editor.title") };
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireCustomizationEditor>
      <EditorFrame>{children}</EditorFrame>
    </RequireCustomizationEditor>
  );
}
