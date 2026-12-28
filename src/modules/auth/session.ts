import { recordDiagnosticPrincipal } from "@/modules/diagnostics/request-context";
import { cache } from "react";
import { auth } from "@/auth";
import { userId } from "./schemas";
import { redirect } from "next/navigation";
import { mobilePrincipal } from "@/modules/mobile-api/context";

const browserUserId = cache(async () => userId((await auth())?.user?.id));
export async function currentUserId() {
  const id = mobilePrincipal.getStore()?.userId ?? (await browserUserId());
  recordDiagnosticPrincipal(id);
  return id;
}
export async function requireUserId() {
  const id = await currentUserId();
  if (!id) redirect("/auth/signin");
  return id;
}
