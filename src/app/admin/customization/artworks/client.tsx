"use client";
import AdminPageLoading from "@/components/admin/admin-page-loading";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/artworks"), {
  ssr: false,
  loading: () => (
    <AdminPageLoading
      variant="library"
      title="nativeLibrary.designLibrary"
      description="nativeLibrary.designDescription"
      workspace
    />
  ),
});
export default function FeaturePage() {
  return <Feature />;
}
