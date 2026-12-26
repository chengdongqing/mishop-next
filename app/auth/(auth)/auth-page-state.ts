"use server";
import { currentUserId } from "@/modules/auth/session";
export async function currentAuthHeaderState() {
  return Boolean(await currentUserId());
}
