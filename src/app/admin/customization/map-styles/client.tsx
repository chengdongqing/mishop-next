"use client";
import AdminPageLoading from "@/components/admin/admin-page-loading";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/map-styles"), {
  ssr: false,
  loading: () => <AdminPageLoading variant="resources" title="nativeLibrary.mapStyles" workspace />,
});
export default function FeaturePage() {
  return <Feature />;
}
