import "server-only";
import { getLocale } from "next-intl/server";
import { createShopT } from "./messages";
export async function getShopT() {
  return createShopT(await getLocale());
}
