import { authMutation } from "./session-cache";
import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { oauthAccounts, users } from "@/lib/schema";
import { smtpConfig } from "./mail";
import {
  linkConfigured,
  linkProvider,
  type LinkIntent,
  type LinkProvider,
} from "./social-link-state";

export async function socialLinkStatus(userId: number) {
  const rows = await getDatabase()
    .select({ provider: oauthAccounts.provider })
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, userId));
  return (["github", "google", "wechat", "alipay"] as const).map((provider) => ({
    provider,
    linked: rows.some((row) => row.provider === provider),
    configured: linkConfigured(provider),
  }));
}
function availableProvider(provider: string) {
  return linkProvider(provider) && linkConfigured(provider);
}
export type LinkResult = "bound" | "unbound" | "conflict" | "last_method" | "failed";
export async function changeSocialLink(
  intent: LinkIntent,
  providerAccountId: string,
): Promise<LinkResult> {
  if (intent.action !== "bind") return "failed";
  try {
    return await getDatabase().transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, intent.userId)).for("update");
      if (!user?.enabled || user.sessionVersion !== intent.sessionVersion) return "failed";
      const links = await tx
        .select()
        .from(oauthAccounts)
        .where(eq(oauthAccounts.userId, user.id))
        .for("update");
      const own = links.find((row) => row.provider === intent.provider);
      if (own) return own.providerAccountId === providerAccountId ? "bound" : "conflict";
      const [existing] = await tx
        .select()
        .from(oauthAccounts)
        .where(
          and(
            eq(oauthAccounts.provider, intent.provider),
            eq(oauthAccounts.providerAccountId, providerAccountId),
          ),
        )
        .for("update");
      if (existing) return "conflict";
      await tx
        .insert(oauthAccounts)
        .values({ userId: user.id, provider: intent.provider, providerAccountId });
      return "bound";
    });
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (
      [error, cause].some(
        (x) => typeof x === "object" && x !== null && "code" in x && x.code === "ER_DUP_ENTRY",
      )
    )
      return "conflict";
    return "failed";
  }
}

/** Only the authenticated account and provider can be removed, never an
 * externally supplied account ID. A version bump revokes all prior sessions. */
export async function unlinkSocialAccount(
  userId: number,
  sessionVersion: number,
  provider: LinkProvider,
): Promise<LinkResult> {
  try {
    return await authMutation(getDatabase(), async (tx, fence) => {
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
      if (!user?.enabled || user.sessionVersion !== sessionVersion) return "failed";
      const links = await tx
        .select()
        .from(oauthAccounts)
        .where(eq(oauthAccounts.userId, user.id))
        .for("update");
      if (!links.some((row) => row.provider === provider)) return "conflict";
      const emailLogin = Boolean(
        user.email && user.emailVerifiedAt && (user.password || smtpConfig()),
      );
      if (
        !emailLogin &&
        !links.some((row) => row.provider !== provider && availableProvider(row.provider))
      )
        return "last_method";
      await fence(user.id);
      await tx
        .delete(oauthAccounts)
        .where(and(eq(oauthAccounts.userId, user.id), eq(oauthAccounts.provider, provider)));
      await tx
        .update(users)
        .set({ sessionVersion: sql`${users.sessionVersion}+1` })
        .where(eq(users.id, user.id));
      return "unbound";
    });
  } catch {
    return "failed";
  }
}
