import "server-only";
import { getLocale } from "next-intl/server";
import { createAdminT } from "./messages";
export async function getAdminT() {
  return createAdminT(await getLocale());
}
