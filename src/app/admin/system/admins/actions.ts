"use server";
import { revalidatePath } from "next/cache";
import {
  changeAdministrator,
  searchAdminCandidates,
  createAdministrator,
} from "@/modules/admin/administrators";
export async function findAdminCandidates(query: string) {
  return searchAdminCandidates(query);
}
export async function updateAdministrator(input: unknown) {
  const result = await changeAdministrator(input);
  if (result.ok) revalidatePath("/admin/system/admins");
  return result;
}

export async function addAdministratorAccount(input: unknown) {
  const result = await createAdministrator(input);
  if (result.ok) revalidatePath("/admin/system/admins");
  return result;
}
