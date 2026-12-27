import { expect, it, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { OrderStatus } from "@/enums/order";
import { GenderType } from "@/enums/user";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { users, oauthAccounts, orders, afterSaleRequests } from "@/lib/schema";
import {
  createTrackedSession,
  validateTrackedSession,
  rotateTrackedSession,
} from "./device-sessions";
import { closeAuthCache } from "./session-cache";
import { issueCode } from "./verification-code";
import { unlinkSocialAccount } from "./social-link-repository";
const actor = vi.hoisted(() => ({ id: 1 }));
vi.mock("@/modules/auth/session", () => ({
  currentUserId: async () => actor.id,
  requireUserId: async () => actor.id,
}));
vi.mock("@/auth", () => ({ signOut: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { changeCustomerStatus, revokeCustomerSessions } from "@/modules/admin/customer-status";
import { modifyPassword, deleteUser, modifyProfile, modifyAccount } from "@/services/users";
import { resetPassword } from "@/services/auth";
it.skipIf(process.env.MISHOP_AUTH_CACHE_FIXTURE !== "1")(
  "Actual password reset/change, admin disable/enable/global signout, unlink and deletion all invalidate warm Redis sessions",
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    const ru = new URL(process.env.REDIS_URL!);
    if (
      url.hostname !== "127.0.0.1" ||
      url.port === "3306" ||
      url.pathname !== "/mishop_test" ||
      ru.hostname !== "127.0.0.1" ||
      ru.port === "6379"
    )
      throw Error("fixture only");
    const db = getDatabase();
    const [admin] = await db.select({ email: users.email }).from(users).where(eq(users.id, 1));
    expect(admin.email).toBe("auth-cache-fixture@example.test");
    const email = `cache-mutation-${randomUUID()}@example.test`;
    try {
      const [u] = await db
        .insert(users)
        .values({
          email,
          emailVerifiedAt: new Date(),
          password: await bcrypt.hash("OldPass123", 10),
          name: "CACHE_MUTATION_FIXTURE",
        })
        .$returningId();
      const a = await createTrackedSession(u.id, 1, "password"),
        b = await createTrackedSession(u.id, 1, "github");
      expect(a && b).toBeTruthy();
      actor.id = 1;
      expect(
        (await changeCustomerStatus({ id: u.id, expected: true, reason: "Fixture disable" })).ok,
      ).toBe(true);
      expect(await validateTrackedSession(u.id, 1, a!)).toBe(false);
      expect(await validateTrackedSession(u.id, 1, b!)).toBe(false);
      expect(
        (await changeCustomerStatus({ id: u.id, expected: false, reason: "Fixture enable" })).ok,
      ).toBe(true);
      expect(await validateTrackedSession(u.id, 1, a!)).toBe(false);
      const c = await createTrackedSession(u.id, 3, "password");
      expect(c).toBeTruthy();
      expect((await revokeCustomerSessions({ id: u.id, reason: "Fixture global revoke" })).ok).toBe(
        true,
      );
      expect(await validateTrackedSession(u.id, 3, c!)).toBe(false);
      const d = await createTrackedSession(u.id, 4, "password");
      expect(d).toBeTruthy();
      actor.id = u.id;
      let form = new FormData();
      form.set("currentPassword", "OldPass123");
      form.set("password", "NewPass456");
      form.set("confirmPassword", "NewPass456");
      expect((await modifyPassword({}, form)).success).toBe(true);
      expect(await validateTrackedSession(u.id, 4, d!)).toBe(false);
      const e = await createTrackedSession(u.id, 5, "email-code");
      expect(e).toBeTruthy();
      expect(await issueCode(email, "reset", "234567")).toBe(true);
      form = new FormData();
      form.set("type", "email");
      form.set("identifier", email);
      form.set("verificationCode", "234567");
      form.set("password", "ResetPass789");
      form.set("confirmPassword", "ResetPass789");
      expect((await resetPassword({}, form)).success).toBe(true);
      expect(await validateTrackedSession(u.id, 5, e!)).toBe(false);
      await db
        .insert(oauthAccounts)
        .values({ userId: u.id, provider: "github", providerAccountId: "cache-mutation-fixture" });
      const f = await createTrackedSession(u.id, 6, "github"),
        g = await createTrackedSession(u.id, 6, "password");
      expect(f && g).toBeTruthy();
      expect(await unlinkSocialAccount(u.id, 6, "github")).toBe("unbound");
      expect(await validateTrackedSession(u.id, 6, g!)).toBe(false);
      expect(await rotateTrackedSession(u.id, f!, 6, 7)).toBe(true);
      expect(await validateTrackedSession(u.id, 7, f!)).toBe(true);
      const profile = new FormData();
      profile.set("name", "FixtureName");
      profile.set("gender", "invalid");
      profile.set("avatarUrl", "/avatar.webp");
      expect((await modifyProfile({}, profile)).errors?.gender).toBeTruthy();
      profile.set("gender", GenderType.FEMALE);
      profile.set("name", new File(["fake"], "name.txt"));
      expect((await modifyProfile({}, profile)).errors?.name).toBeTruthy();
      profile.set("name", "FixtureName");
      expect((await modifyProfile({}, profile)).success).toBe(true);
      const [saved] = await db
        .select({ name: users.name, gender: users.gender })
        .from(users)
        .where(eq(users.id, u.id));
      expect(saved).toEqual({ name: "FixtureName", gender: GenderType.FEMALE });

      const change = new FormData();
      change.set("type", "email");
      change.set("account", "new-fixture@example.test");
      change.set("verificationCode", new File(["123456"], "pin.txt"));
      expect((await modifyAccount({}, change)).success).toBe(false);

      const [open] = await db
        .insert(orders)
        .values({
          orderNumber: "fixture-" + randomUUID(),
          userId: u.id,
          productsCount: 1,
          productsAmount: "1",
          shippingFee: "0",
          discountAmount: "0",
          payableAmount: "1",
          recipientName: "Fixture",
          recipientPhone: "13900000000",
          recipientAddress: "Fixture",
          status: OrderStatus.PENDING_PAYMENT,
        })
        .$returningId();
      expect((await deleteUser()).ok).toBe(false);
      expect(await validateTrackedSession(u.id, 7, f!)).toBe(true);
      await db.update(orders).set({ status: OrderStatus.COMPLETED }).where(eq(orders.id, open.id));
      const [afterSale] = await db
        .insert(afterSaleRequests)
        .values({
          orderId: open.id,
          userId: u.id,
          kind: "return_refund",
          state: "requested",
          reason: "Fixture",
          amount: "1",
        })
        .$returningId();
      expect((await deleteUser()).ok).toBe(false);
      await db
        .update(afterSaleRequests)
        .set({ state: "refunded" })
        .where(eq(afterSaleRequests.id, afterSale.id));
      await db.update(orders).set({ status: OrderStatus.REFUNDED }).where(eq(orders.id, open.id));
      expect((await deleteUser()).ok).toBe(true);
      expect(
        (await db.select({ id: orders.id }).from(orders).where(eq(orders.id, open.id)))[0]?.id,
      ).toBe(open.id);
      expect(await validateTrackedSession(u.id, 7, f!)).toBe(false);
    } finally {
      await closeAuthCache();
      await closeDatabase();
      globalThis.mishopRedis?.disconnect();
      globalThis.mishopRedis = undefined;
    }
  },
  30000,
);
