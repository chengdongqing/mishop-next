"use server";
import { parseSeo, seoScope } from "@/modules/storefront/seo-model";
import { saveSeo, SEO_TAG, readSeo, existsSeoTarget } from "@/modules/storefront/seo";
import { requireAdminPermission } from "@/modules/admin/catalog";
import { parseAppearance } from "@/modules/storefront/appearance-model";
import {
  APPEARANCE_TAG,
  saveArtworkEngine,
  saveStorefrontAppearance,
} from "@/modules/storefront/appearance";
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

export async function updateSeo(input: unknown, target: unknown = "global") {
  const actor = await requireAdminPermission("canManageAppearance", "/admin/system/settings");
  const settings = parseSeo(input);
  const scope = seoScope(target);
  if (!scope || !settings) return Result.fail("invalid");
  if (!(await existsSeoTarget(scope))) return Result.fail("missing");
  if (!(await saveSeo(settings, actor, scope))) return Result.fail("forbidden");
  expirePublicTags([SEO_TAG + ":" + scope]);
  revalidatePath("/admin/system/settings");
  return Result.ok(settings);
}

export async function loadPageSeo(target: unknown) {
  await requireAdminPermission("canManageAppearance", "/admin/system/settings");
  const scope = seoScope(target);
  if (!scope || !(await existsSeoTarget(scope))) return Result.fail("missing");
  return Result.ok(await readSeo(scope));
}

export async function updateArtworkEngine(input: unknown) {
  const actor = await requireAdminPermission("canManageAppearance", "/admin/system/settings");
  if (input !== "svg" && input !== "canvas") return Result.fail("invalid");
  if (!(await saveArtworkEngine(input, actor))) return Result.fail("forbidden");
  expirePublicTags([APPEARANCE_TAG]);
  revalidatePath("/admin/system/settings");
  await publishRealtime({ topic: "storefront" });
  return Result.ok(input);
}
