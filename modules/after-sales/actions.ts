"use server";
import { revalidatePath } from "next/cache";
import { changeAfterSale, requestAfterSale } from "./service";
function refresh() {
  revalidatePath("/orders", "layout");
  revalidatePath("/admin/after-sales");
  revalidatePath("/admin/orders", "layout");
}
export async function submitAfterSale(input: unknown) {
  const result = await requestAfterSale(input);
  if (result.ok) refresh();
  return result;
}
export async function operateAfterSale(input: unknown) {
  const result = await changeAfterSale(input);
  if (result.ok) refresh();
  return result;
}
