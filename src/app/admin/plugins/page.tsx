import { redirect } from "next/navigation";

/** Redirect obsolete bookmarks to native customization. */
export default function RetiredPluginPage() {
  redirect("/admin/customization/customized-products");
}
