"use server";
import { requireAdminPermission } from "@/modules/admin/catalog";
import { parseAppearance } from "@/modules/storefront/appearance-model";
import { APPEARANCE_TAG, saveStorefrontAppearance } from "@/modules/storefront/appearance";
import { expirePublicTags } from "@/modules/storefront/public-cache";
import { publishRealtime } from "@/infrastructure/realtime";
import { revalidatePath } from "next/cache";
import { Result } from "@/lib/result";

export async function updateStorefrontAppearance(input: unknown) {
  const actor = await requireAdminPermission("canManageAppearance", "/admin/system/settings");
  const appearance = parseAppearance(input);
  if (!appearance || (appearance.mode === "scheduled" && appearance.endsAt! <= Date.now()))
    return Result.fail("invalid");
  if (!(await saveStorefrontAppearance(appearance, actor))) return Result.fail("forbidden");
  expirePublicTags([APPEARANCE_TAG]);
  revalidatePath("/admin/system/settings");
  await publishRealtime({ topic: "storefront" });
  return Result.ok(appearance);
}
