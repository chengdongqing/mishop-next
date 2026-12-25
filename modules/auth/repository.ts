import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { googleId } from "./google-identity";
import { users, customerStatusEvents, oauthAccounts } from "@/lib/schema";

const identity = { id: users.id, sessionVersion: users.sessionVersion, enabled: users.enabled };
export async function findPasswordAccount(identifier: string, legacy = false) {
  const [account] = await getDatabase()
    .select({ ...identity, password: users.password })
    .from(users)
    .where(
      legacy
        ? and(eq(users.phone, identifier), isNull(users.emailVerifiedAt))
        : and(eq(users.email, identifier), isNotNull(users.emailVerifiedAt)),
    )
    .limit(1);
  return account;
}
type AccountIdentity = { id: number; sessionVersion: number; enabled: boolean };
export async function findEmailAccount(address: string): Promise<AccountIdentity | undefined> {
  const [account] = await getDatabase()
    .select(identity)
    .from(users)
    .where(and(eq(users.email, address), isNotNull(users.emailVerifiedAt)))
    .limit(1);
  return account;
}
export type SocialProvider = "github" | "google" | "wechat" | "alipay";
type SocialIdentity = AccountIdentity & { email: string | null; emailVerifiedAt: Date | null };
export async function findSocialAccount(
  provider: SocialProvider,
  providerAccountId: string,
): Promise<SocialIdentity | undefined> {
  return (
    await getDatabase()
      .select({ ...identity, email: users.email, emailVerifiedAt: users.emailVerifiedAt })
      .from(oauthAccounts)
      .innerJoin(users, eq(users.id, oauthAccounts.userId))
      .where(
        and(
          eq(oauthAccounts.provider, provider),
          eq(oauthAccounts.providerAccountId, providerAccountId),
          sql`BINARY ${oauthAccounts.providerAccountId} = BINARY ${providerAccountId}`,
        ),
      )
      .limit(1)
  )[0];
}
export function githubId(value: unknown): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === "string" && /^[1-9]\d{0,30}$/.test(value) ? value : null;
}
function duplicateKey(error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined;
  return [error, cause].some(
    (x) => typeof x === "object" && x !== null && "code" in x && x.code === "ER_DUP_ENTRY",
  );
}
/** The social identity is selected exclusively by provider ID. An email may
 * enrich only that account, never select, merge, or overwrite any account. */
export async function bindSocialVerifiedEmail(userId: number, verifiedEmail: string) {
  try {
    const [result] = await getDatabase()
      .update(users)
      .set({ email: verifiedEmail, emailVerifiedAt: new Date() })
      .where(
        and(
          eq(users.id, userId),
          eq(users.enabled, true),
          isNull(users.email),
          isNull(users.emailVerifiedAt),
        ),
      );
    return result.affectedRows ? ("bound" as const) : ("unchanged" as const);
  } catch (error) {
    // The unique email constraint is the final race-safe authority; if already
    // used (even by an unverified local account), keep the social identity separate.
    if (!duplicateKey(error)) throw error;
    return "collision" as const;
  }
}
export async function provisionSocialAccount(
  provider: SocialProvider,
  providerAccountId: string,
  name: string | null,
) {
  const validate =
    provider === "github"
      ? githubId
      : provider === "google"
        ? googleId
        : (value: string) => (/^[a-f0-9]{64}$/.test(value) ? value : null);
  if (validate(providerAccountId) !== providerAccountId) return null;
  const existing = await findSocialAccount(provider, providerAccountId);
  if (existing) return existing;
  try {
    await getDatabase().transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name, phone: null, password: null, email: null })
        .$returningId();
      await tx.insert(oauthAccounts).values({ provider, providerAccountId, userId: user.id });
    });
  } catch (error) {
    if (!duplicateKey(error)) throw error;
  }
  return findSocialAccount(provider, providerAccountId);
}
// Retain existing integration-test helpers; both providers share storage.
export const findGithubAccount = (id: string) => findSocialAccount("github", id);
export const provisionGithubAccount = (id: string, name: string | null) =>
  provisionSocialAccount("github", id, name);
export const bindGithubVerifiedEmail = bindSocialVerifiedEmail;
export async function sessionIsCurrent(id: number, version: number) {
  const [account] = await getDatabase()
    .select({ sessionVersion: users.sessionVersion })
    .from(users)
    .where(and(eq(users.id, id), eq(users.enabled, true)))
    .limit(1);
  return account?.sessionVersion === version;
}
export async function findDisabledReason(userId: number) {
  const [event] = await getDatabase()
    .select({ reason: customerStatusEvents.reason })
    .from(customerStatusEvents)
    .where(
      and(
        eq(customerStatusEvents.userId, userId),
        eq(customerStatusEvents.action, "status_change"),
        eq(customerStatusEvents.enabled, false),
      ),
    )
    .orderBy(desc(customerStatusEvents.id))
    .limit(1);
  return event?.reason;
}
