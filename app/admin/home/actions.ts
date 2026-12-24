"use server";
import { saveContent } from "@/modules/admin/content";
import { revalidatePath } from "next/cache";
export async function updateContent(input: unknown) {
  const result = await saveContent(input);
  if (result.ok) {
    revalidatePath("/admin/home");
    revalidatePath("/admin/videos");
    revalidatePath("/(shop)", "layout");
    revalidatePath("/");
    revalidatePath("/videos");
  }
  return result;
}
