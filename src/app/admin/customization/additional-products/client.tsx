"use client";
import AdminPageLoading from "@/components/admin/admin-page-loading";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/additional-products"), {
  ssr: false,
  loading: () => (
    <AdminPageLoading variant="resources" title="nativeLibrary.additionalProducts" workspace />
  ),
});
export default function FeaturePage() {
  return <Feature />;
}
