import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq, and } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { authSessions, mobileRefreshTokens as tokens, users } from "@/lib/schema";
import { authMutation, SESSION_IDLE_MS } from "@/modules/auth/session-cache";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { admitted } from "./admission";
import { ApiError } from "./errors";
import type { MobilePrincipal } from "./context";

export type SessionMode = "native" | "web";
function digest(mode: SessionMode, raw: string) {
  return createHash("sha256")
    .update(JSON.stringify(["mobile-refresh-v1", authCacheNamespace(), mode, raw]))
    .digest("hex");
}
function generate(mode: SessionMode) {
  const refreshToken = randomBytes(32).toString("base64url");
  return { refreshToken, hash: digest(mode, refreshToken) };
}

export async function issueRefresh(principal: MobilePrincipal, mode: SessionMode) {
  const db = getDatabase();
  const [session] = await db
    .select({ expires: authSessions.expiresAt })
    .from(authSessions)
    .where(
      and(
        eq(authSessions.id, principal.sessionId),
        eq(authSessions.userId, principal.userId),
        eq(authSessions.sessionVersion, principal.version),
      ),
    );
  if (!session) throw Error("Session unavailable");
  const { refreshToken, hash } = generate(mode);
  await db.insert(tokens).values({ digest: hash, sessionId: principal.sessionId });
  return { refreshToken, refreshExpiresAt: session.expires.toISOString() };
}

// Resolve the owner without locking. Recheck under user -> device -> token
// locks, in the same order as device removal and account mutations.
export async function consumeRefresh(mode: SessionMode, raw: string, logout: boolean) {
  const db = getDatabase(),
    hash = digest(mode, raw);
  const [owner] = await db
    .select({ userId: authSessions.userId, sid: tokens.sessionId })
    .from(tokens)
    .innerJoin(authSessions, eq(tokens.sessionId, authSessions.id))
    .where(eq(tokens.digest, hash));
  if (!owner) return null;
  return authMutation(db, async (tx, fence) => {
    const [user] = await tx
      .select({ enabled: users.enabled, version: users.sessionVersion })
      .from(users)
      .where(eq(users.id, owner.userId))
      .for("update");
    if (!user?.enabled) return null;
    const [session] = await tx
      .select({ last: authSessions.lastActivityAt, expires: authSessions.expiresAt })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.id, owner.sid),
          eq(authSessions.userId, owner.userId),
          eq(authSessions.sessionVersion, user.version),
        ),
      )
      .for("update");
    if (!session) return null;
    const [token] = await tx
      .select({ used: tokens.consumedAt })
      .from(tokens)
      .where(and(eq(tokens.digest, hash), eq(tokens.sessionId, owner.sid)))
      .for("update");
    if (!token) return null;
    const now = new Date();
    const expired =
      session.expires <= now || session.last.getTime() <= now.getTime() - SESSION_IDLE_MS;
    // Bound growth even when the caller presents a different valid token
    // every time. Never suppress replay handling or device logout.
    if (
      !logout &&
      !token.used &&
      !expired &&
      !(await admitted("rotate-device", owner.sid, 12, 300))
    )
      throw new ApiError(429, "rate_limited");
    // Fence the Redis session cache before changing device lifetime or removing it.
    await fence(owner.userId);
    if (logout || token.used || expired) {
      await tx.delete(authSessions).where(eq(authSessions.id, owner.sid));
      // Return instead of throwing so replay revocation commits.
      return logout ? { revoked: true as const } : null;
    }
    const next = generate(mode);
    await tx.update(tokens).set({ consumedAt: now }).where(eq(tokens.digest, hash));
    await tx.insert(tokens).values({ digest: next.hash, sessionId: owner.sid });
    await tx
      .update(authSessions)
      .set({ lastActivityAt: now })
      .where(eq(authSessions.id, owner.sid));
    return {
      revoked: false as const,
      principal: { userId: owner.userId, sessionId: owner.sid, version: user.version },
      refreshToken: next.refreshToken,
      refreshExpiresAt: session.expires.toISOString(),
    };
  });
}
