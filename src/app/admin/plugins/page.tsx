import { redirect } from "next/navigation";

/** Redirect plugin entry URLs to native customization. */
export default function RetiredPluginPage() {
  redirect("/admin/customization/customized-products");
}
