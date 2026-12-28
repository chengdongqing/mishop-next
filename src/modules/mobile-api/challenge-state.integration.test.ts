import { randomUUID, createHash } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { getRedis, closeRedis } from "@/infrastructure/redis";
import {
  createQrChallenge,
  inspectQrChallenge,
  approveQrChallenge,
  consumeQrChallenge,
} from "./qr-state";
import {
  challengeKey,
  reserveChallenge,
  inspectChallenge,
  approveChallenge,
  exchangeChallenge,
  hashProof,
} from "./challenge-state";
const fixture = process.env.MISHOP_MOBILE_QA === "1";
it.skipIf(!fixture)(
  "real isolated Redis atomically binds QR and PKCE, limits attempts, expires and never replays",
  async () => {
    const redis = new URL(process.env.TEST_REDIS_URL!);
    const db = new URL(process.env.TEST_DATABASE_URL!);
    if (
      redis.hostname !== "127.0.0.1" ||
      redis.port === "6379" ||
      db.hostname !== "127.0.0.1" ||
      db.port === "3306" ||
      db.pathname !== "/mishop_test"
    )
      throw Error("Only isolated QA");
    vi.stubEnv("REDIS_URL", redis.toString());
    vi.stubEnv("DATABASE_URL", db.toString());
    vi.stubEnv("AUTH_CACHE_NAMESPACE", "mobile-qa-test-" + randomUUID());
    const device = { browserFamily: "Chrome", osFamily: "macOS" },
      origin = "https://shop.example.test";
    const one = { userId: 7, version: 1, sessionId: "a".repeat(64) },
      two = { userId: 8, version: 1, sessionId: "b".repeat(64) };
    const keys: string[] = [];
    try {
      const challenge = await createQrChallenge(device, origin);
      keys.push(challengeKey("qr", challenge.id));
      const phone = await inspectQrChallenge(challenge.id);
      expect(phone).toMatchObject({ status: "pending", device, origin });
      expect(phone).not.toHaveProperty("code");
      expect(phone).not.toHaveProperty("secret");
      expect(await inspectQrChallenge(challenge.id, "b".repeat(64), true)).toBeNull();
      expect(await consumeQrChallenge(challenge.id, challenge.secret)).toBeNull();
      const approve = await Promise.all([
        approveQrChallenge(challenge.id, challenge.code, one),
        approveQrChallenge(challenge.id, challenge.code, two),
      ]);
      expect(approve.sort()).toEqual(["approved", "unavailable"]);
      expect(await consumeQrChallenge(challenge.id, "c".repeat(64))).toBeNull();
      const exchange = await Promise.all([
        consumeQrChallenge(challenge.id, challenge.secret),
        consumeQrChallenge(challenge.id, challenge.secret),
      ]);
      expect(exchange.filter(Boolean)).toHaveLength(1);
      expect([7, 8]).toContain(exchange.find(Boolean)?.userId);
      expect(await consumeQrChallenge(challenge.id, challenge.secret)).toBeNull();

      const invalid = await createQrChallenge(device, origin);
      keys.push(challengeKey("qr", invalid.id));
      const wrong = invalid.code === "111111" ? "222222" : "111111";
      for (let i = 0; i < 5; i++)
        expect(await approveQrChallenge(invalid.id, wrong, one)).toBe("mismatch");
      expect(await inspectQrChallenge(invalid.id)).toBeNull();
      expect(await approveQrChallenge(invalid.id, invalid.code, one)).toBe("unavailable");

      const expired = await createQrChallenge(device, origin);
      keys.push(challengeKey("qr", expired.id));
      await getRedis().expire(challengeKey("qr", expired.id), 0);
      expect(await inspectQrChallenge(expired.id)).toBeNull();
      expect(await consumeQrChallenge(expired.id, expired.secret)).toBeNull();

      const verifier = "test-verifier-" + createHash("sha256").update(randomUUID()).digest("hex");
      const oauth = await reserveChallenge(
        "oauth",
        hashProof(verifier),
        device,
        origin,
        300,
        "wechat",
      );
      keys.push(challengeKey("oauth", oauth.id));
      expect(await inspectChallenge("oauth", oauth.id)).toMatchObject({ provider: "wechat" });
      expect(await exchangeChallenge("oauth", oauth.id, hashProof("wrong"))).toBeNull();
      expect(await exchangeChallenge("oauth", oauth.id, hashProof(verifier))).toEqual({
        status: "pending",
      });
      // An authorization for one login type is never accepted by another.
      expect(await approveChallenge("qr", oauth.id, oauth.code, one)).toBe("unavailable");
      expect(await approveChallenge("oauth", oauth.id, oauth.code, one)).toBe("approved");
      expect(await exchangeChallenge("oauth", oauth.id, hashProof("wrong"))).toBeNull();
      expect(await exchangeChallenge("oauth", oauth.id, hashProof(verifier))).toEqual({
        status: "approved",
        principal: one,
      });
      expect(await exchangeChallenge("oauth", oauth.id, hashProof(verifier))).toBeNull();
    } finally {
      if (keys.length) await getRedis().del(...keys);
      closeRedis();
      vi.unstubAllEnvs();
    }
  },
);
