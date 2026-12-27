import { readFlashAdmin } from "@/modules/flash-sale/admin";
import FlashAdmin from "./editor";
export default async function FlashSales() {
  const data = await readFlashAdmin();
  return <FlashAdmin {...data} />;
}
