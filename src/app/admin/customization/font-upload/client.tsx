"use client";
import AdminPageLoading from "@/components/admin/admin-page-loading";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/font-upload"), {
  ssr: false,
  loading: () => <AdminPageLoading variant="fonts" title="nativeLibrary.uploadFonts" workspace />,
});
export default function FeaturePage() {
  return <Feature />;
}
