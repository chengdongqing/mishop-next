import { and, desc, eq } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { users, customerStatusEvents } from "@/lib/schema";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const identity = { id: users.id, sessionVersion: users.sessionVersion, enabled: users.enabled };
export async function findPasswordAccount(identifier: string) {
  const [account] = await getDatabase()
    .select({ ...identity, password: users.password })
    .from(users)
    .where(identifier.includes("@") ? eq(users.email, identifier) : eq(users.phone, identifier))
    .limit(1);
  return account;
}
export async function findOrCreatePhoneAccount(phone: string) {
  const db = getDatabase();
  const find = async () =>
    (await db.select(identity).from(users).where(eq(users.phone, phone)).limit(1))[0];
  const existing = await find();
  if (existing) return existing;
  // 短信注册没有用户设置的密码，使用随机不可输入的占位密码。
  const password = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
  await db.insert(users).values({ phone, password }).onDuplicateKeyUpdate({ set: { phone } });
  return find();
}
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
