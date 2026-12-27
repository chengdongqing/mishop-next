import "server-only";
import { eq } from "drizzle-orm";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, users } from "@/lib/schema";

export type CustomizationPermission = "anonymous" | "forbidden" | "reader" | "editor";

/** Only MiShop's current session and enabled user/catalog permissions apply. */
export async function customizationPermission(): Promise<CustomizationPermission> {
  const actor = await currentUserId();
  if (!actor) return "anonymous";
  const [row] = await getDatabase()
    .select({
      enabled: users.enabled,
      reader: adminReaders.canReadCatalog,
      editor: adminReaders.canEditCatalog,
    })
    .from(adminReaders)
    .innerJoin(users, eq(users.id, adminReaders.userId))
    .where(eq(adminReaders.userId, actor))
    .limit(1);
  if (!row?.enabled || !row.reader) return "forbidden";
  return row.editor ? "editor" : "reader";
}

export function validOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const source = new URL(origin);
    const target = new URL(request.url);
    const host = request.headers.get("host") || target.host;
    return source.host === host && source.protocol === target.protocol;
  } catch {
    return false;
  }
}
