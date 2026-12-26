import { auth } from "@/auth";
import { userId } from "@/modules/auth/schemas";
import { getShopT } from "@/i18n/shop/server";
import { listTrackedSessions, sessionId } from "@/modules/auth/device-sessions";
import { redirect } from "next/navigation";
import Title from "../title";
import DeviceList from "./device-list";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.deviceManagement") };
}

export default async function DevicePage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const session = await auth();
  const id = userId(session?.user?.id),
    version = session?.sessionVersion;
  if (!id || !version) redirect("/auth/signin?callback=%2Faccount%2Fdevices");
  const current = sessionId(session?.sessionId);
  const devices = await listTrackedSessions(id, version);
  const { result } = await searchParams;
  const t = await getShopT();
  return (
    <>
      <Title>{t("shopHome.deviceManagement")}</Title>
      <DeviceList
        current={current}
        available={devices.available}
        rows={devices.rows}
        result={result}
      />
    </>
  );
}
