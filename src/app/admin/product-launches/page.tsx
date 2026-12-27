import { Suspense } from "react";
import { readLaunchAdmin, findLaunchProducts } from "@/modules/product-launch/admin";
import { getDatabase } from "@/infrastructure/database";
import { databaseClock } from "@/modules/product-launch/policy";
import LaunchEditor from "./editor";
export default async function ProductLaunches() {
  return (
    <Suspense fallback={<LaunchEditor loading rows={[]} initialOptions={[]} serverNow={0} />}>
      <Activities />
    </Suspense>
  );
}
async function Activities() {
  const [rows, options] = await Promise.all([readLaunchAdmin(), findLaunchProducts("")]);
  const serverNow = await databaseClock(getDatabase());
  return <LaunchEditor rows={rows} initialOptions={options} serverNow={serverNow} />;
}
