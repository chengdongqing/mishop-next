"use client";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/map-styles"), {
  ssr: false,
  loading: () => <AdminSkeleton variant="resources" />,
});
export default function FeaturePage() {
  return <Feature />;
}
