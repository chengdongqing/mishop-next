"use client";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import dynamic from "next/dynamic";
const Feature = dynamic(() => import("@pod/features/(admin)/(main)/font-upload"), {
  ssr: false,
  loading: () => <AdminSkeleton variant="table" />,
});
export default function FeaturePage() {
  return <Feature />;
}
