"use server";
import { readOAuthAvailability } from "@/modules/auth/provider-availability";
export async function oauthAvailability() {
  return readOAuthAvailability();
}
