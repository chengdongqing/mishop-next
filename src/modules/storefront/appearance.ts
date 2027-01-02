import "server-only";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, storefrontAppearanceSettings } from "@/lib/schema";
import { publicData } from "./public-cache";
import { normalAppearance, parseAppearance, type StorefrontAppearance } from "./appearance-model";

export const APPEARANCE_TAG = "shop:appearance";

export async function readStorefrontAppearance(): Promise<StorefrontAppearance> {
  return publicData(["appearance"], [APPEARANCE_TAG], async () => {
    const [row] = await getDatabase()
      .select({
        mode: storefrontAppearanceSettings.mode,
        startsAt: storefrontAppearanceSettings.startsAt,
        endsAt: storefrontAppearanceSettings.endsAt,
      })
      .from(storefrontAppearanceSettings)
      .where(eq(storefrontAppearanceSettings.id, 1));
    return parseAppearance(row) ?? normalAppearance;
  });
}

export async function saveStorefrontAppearance(appearance: StorefrontAppearance, actorId: number) {
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canManageAppearance })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return false;
    await tx
      .insert(storefrontAppearanceSettings)
      .values({ id: 1, ...appearance, updatedBy: actorId })
      .onDuplicateKeyUpdate({ set: { ...appearance, updatedBy: actorId } });
    return true;
  });
}

export function readArtworkEngine() {
  return publicData(["artwork-engine"], [APPEARANCE_TAG], async () => {
    const [row] = await getDatabase()
      .select({ engine: storefrontAppearanceSettings.artworkEngine })
      .from(storefrontAppearanceSettings)
      .where(eq(storefrontAppearanceSettings.id, 1));
    return row?.engine ?? "canvas";
  });
}

export async function saveArtworkEngine(artworkEngine: "canvas" | "svg", actorId: number) {
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canManageAppearance })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return false;
    await tx
      .insert(storefrontAppearanceSettings)
      .values({ id: 1, artworkEngine, updatedBy: actorId })
      .onDuplicateKeyUpdate({ set: { artworkEngine, updatedBy: actorId } });
    return true;
  });
}
