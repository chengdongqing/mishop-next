"use server";
import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";
import { sessionId, revokeTrackedSession } from "@/modules/auth/device-sessions";
import { userId } from "@/modules/auth/schemas";

export async function revokeDevice(form: FormData) {
  const session = await auth();
  const id = userId(session?.user?.id),
    version = session?.sessionVersion;
  if (!id || !version) redirect("/auth/signin");
  const requested = sessionId(form.get("device"));
  if (!requested || !(await revokeTrackedSession(id, version, requested)))
    redirect("/account/devices?result=failed");
  if (requested === sessionId(session?.sessionId)) {
    await signOut({ redirectTo: "/auth/signin" });
    return;
  }
  redirect("/account/devices?result=revoked");
}
