import { Suspense } from "react";
import { readFlashAdmin } from "@/modules/flash-sale/admin";
import FlashAdmin from "./editor";
export default async function FlashSales() {
  return (
    <Suspense
      fallback={<FlashAdmin loading sessions={[]} options={[]} ready={false} serverNow={0} />}
    >
      <Activities />
    </Suspense>
  );
}
async function Activities() {
  const data = await readFlashAdmin();
  return <FlashAdmin {...data} />;
}
