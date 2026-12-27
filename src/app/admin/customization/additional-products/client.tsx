"use client";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/additional-products"), {
  ssr: false,
  loading: () => <AdminSkeleton variant="resources" />,
});
export default function FeaturePage() {
  return <Feature />;
}
