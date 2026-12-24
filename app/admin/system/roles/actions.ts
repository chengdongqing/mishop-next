"use server";
import { changeRole } from "@/modules/admin/administrators";
import { revalidatePath } from "next/cache";
export async function mutateRole(input: unknown) {
  const result = await changeRole(input);
  if (result.ok) revalidatePath("/admin/system", "layout");
  return result;
}
