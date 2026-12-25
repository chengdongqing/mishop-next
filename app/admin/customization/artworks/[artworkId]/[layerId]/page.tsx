"use client";
import dynamic from "next/dynamic";
import AdminSkeleton from "@/components/admin/admin-skeleton";
const Feature = dynamic(() => import("@pod/features/(admin)/artwork-editor/layers"), {
  ssr: false,
  loading: () => <AdminSkeleton variant="layer" />,
});
export default function Page() {
  return <Feature />;
}
