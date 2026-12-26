import { expect, it, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDatabase, getDatabase } from "@/infrastructure/database";
import { closeAuthCache } from "./session-cache";
import { getRedis } from "@/infrastructure/redis";
import { oauthAccounts, users } from "@/lib/schema";
import { changeSocialLink, unlinkSocialAccount } from "./social-link-repository";
import {
  reserveLink,
  readLink,
  consumeLink,
  stateHash,
  type LinkIntent,
} from "./social-link-state";

it.skipIf(process.env.MISHOP_AUTH_FIXTURE !== "1")(
  "real disposable DB and Redis enforce identity ownership, fallback login and one-time state",
  async () => {
    const db = new URL(process.env.TEST_DATABASE_URL!);
    const redis = new URL(process.env.TEST_REDIS_URL!);
    if (
      db.hostname !== "127.0.0.1" ||
      db.port === "3306" ||
      db.pathname !== "/mishop_test" ||
      redis.hostname !== "127.0.0.1" ||
      redis.port === "6379"
    )
      throw Error("Not disposable");
    vi.stubEnv("DATABASE_URL", db.toString());
    vi.stubEnv("REDIS_URL", redis.toString());
    vi.stubEnv("AUTH_GITHUB_ID", "fixture");
    vi.stubEnv("AUTH_GITHUB_SECRET", "fixture");
    vi.stubEnv("AUTH_GOOGLE_ID", "fixture");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "fixture");
    vi.stubEnv("SMTP_HOST", "");
    try {
      const conn = getDatabase();
      const [a] = await conn
        .insert(users)
        .values({
          email: "linkfixture@example.invalid",
          emailVerifiedAt: new Date(),
          password: "fixture-hash",
        })
        .$returningId();
      const [b] = await conn
        .insert(users)
        .values({
          name: "Synthetic social only",
          phone: "13800009999",
          password: "fixture-old-password",
        })
        .$returningId();
      const base: LinkIntent = {
        provider: "github",
        action: "bind",
        userId: a.id,
        sessionVersion: 1,
        stateHash: stateHash(randomUUID()),
        cookieHash: "fixture",
      };
      await reserveLink(base);
      const state = await readLink(base.stateHash);
      if (!state || state === "used") throw Error("Missing fixture state");
      expect(
        await Promise.all([consumeLink(state.raw, base), consumeLink(state.raw, base)]),
      ).toEqual(expect.arrayContaining([true, false]));
      expect(await readLink(base.stateHash)).toBe("used");
      expect(await changeSocialLink(base, "8200001")).toBe("bound");
      expect(await changeSocialLink({ ...base, userId: b.id }, "8200001")).toBe("conflict");
      expect(await unlinkSocialAccount(a.id, 99, "github")).toBe("failed");
      expect(
        await changeSocialLink({ ...base, provider: "google", userId: b.id }, "only-fixture"),
      ).toBe("bound");
      expect(await unlinkSocialAccount(b.id, 1, "google")).toBe("last_method");
      const unbinds = await Promise.all([
        unlinkSocialAccount(a.id, 1, "github"),
        unlinkSocialAccount(a.id, 1, "github"),
      ]);
      expect(unbinds).toEqual(expect.arrayContaining(["unbound", "failed"]));
      const [owner] = await conn.select().from(users).where(eq(users.id, a.id));
      expect(owner.email).toBe("linkfixture@example.invalid");
      expect(owner.sessionVersion).toBe(2);
      expect(await conn.select().from(oauthAccounts).where(eq(oauthAccounts.userId, a.id))).toEqual(
        [],
      );
      expect(await changeSocialLink(base, "8200001")).toBe("failed");
      // The local provider records always use app-scoped identities, even when
      // live China website credentials are absent. Direct unbind still works.
      vi.stubEnv("AUTH_WECHAT_ID", "");
      vi.stubEnv("AUTH_ALIPAY_ID", "");
      const wx = { ...base, provider: "wechat" as const, sessionVersion: 2 };
      const ali = { ...base, provider: "alipay" as const, sessionVersion: 2 };
      const wxId = stateHash("wechat-fixture");
      const aliId = stateHash("alipay-fixture");
      expect(await changeSocialLink(wx, wxId)).toBe("bound");
      expect(await changeSocialLink(ali, aliId)).toBe("bound");
      expect(await changeSocialLink({ ...wx, userId: b.id, sessionVersion: 1 }, wxId)).toBe(
        "conflict",
      );
      expect(await unlinkSocialAccount(a.id, 2, "wechat")).toBe("unbound");
      expect(await unlinkSocialAccount(a.id, 3, "alipay")).toBe("unbound");
      expect(await conn.select().from(oauthAccounts).where(eq(oauthAccounts.userId, a.id))).toEqual(
        [],
      );
      const [finalOwner] = await conn.select().from(users).where(eq(users.id, a.id));
      expect(finalOwner.email).toBe("linkfixture@example.invalid");
      expect(finalOwner.sessionVersion).toBe(4);
    } finally {
      getRedis().disconnect();
      globalThis.mishopRedis = undefined;
      await closeAuthCache();
      await closeDatabase();
      vi.unstubAllEnvs();
    }
  },
);
