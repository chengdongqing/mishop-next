"use server";
import { PUBLIC_TAGS, expirePublicTags } from "@/modules/storefront/public-cache";
import { currentUserId } from "@/modules/auth/session";
import { saveLegalDocument } from "@/modules/legal/repository";
import { revalidatePath } from "next/cache";
export async function saveLegal(input: unknown) {
  const result = await saveLegalDocument(await currentUserId(), input);
  if (result.ok) {
    expirePublicTags([PUBLIC_TAGS.legal(result.record.kind, result.record.locale)]);
    revalidatePath("/admin/legal");
    revalidatePath("/legal/" + result.record.kind);
    revalidatePath("/" + result.record.locale + "/legal/" + result.record.kind);
  }
  return result;
}
