import { cache } from "react";
import { auth } from "@/auth";
import { userId } from "./schemas";
import { redirect } from "next/navigation";

export const currentUserId = cache(async () => userId((await auth())?.user?.id));
export async function requireUserId() {
  const id = await currentUserId();
  if (!id) redirect("/auth/signin");
  return id;
}
