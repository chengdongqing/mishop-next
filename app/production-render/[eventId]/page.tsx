import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { readNativeRenderPlan } from "@/modules/customization/native-print-jobs";
import ProductionRenderer from "@pod/features/production-render/ProductionRenderer";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function NativeRenderPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params,
    h = await headers();
  const plan = await readNativeRenderPlan(
    eventId,
    h.get("x-pod-production-render-secret"),
    h.get("host"),
  );
  if (!plan) notFound();
  return <ProductionRenderer plan={plan} />;
}
