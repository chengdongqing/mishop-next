import { cache } from "react";
import { auth } from "@/auth";
import { userId } from "./schemas";
import { redirect } from "next/navigation";
import { mobilePrincipal } from "@/modules/mobile-api/context";

const browserUserId = cache(async () => userId((await auth())?.user?.id));
export async function currentUserId() {
  return mobilePrincipal.getStore()?.userId ?? browserUserId();
}
export async function requireUserId() {
  const id = await currentUserId();
  if (!id) redirect("/auth/signin");
  return id;
}
