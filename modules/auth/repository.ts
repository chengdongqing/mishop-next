import { eq } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { users } from "@/lib/schema";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const identity = { id: true, sessionVersion: true } as const;
export function findPasswordAccount(identifier: string) {
  return getDatabase().query.users.findFirst({
    columns: { ...identity, password: true },
    where: identifier.includes("@") ? eq(users.email, identifier) : eq(users.phone, identifier),
  });
}

export async function findOrCreatePhoneAccount(phone: string) {
  const db = getDatabase();
  const find = () => db.query.users.findFirst({ columns: identity, where: eq(users.phone, phone) });
  const existing = await find();
  if (existing) return existing;
  // 短信注册没有用户设置的密码，使用随机不可输入的占位密码。
  const password = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
  await db.insert(users).values({ phone, password }).onDuplicateKeyUpdate({ set: { phone } });
  return find();
}

export async function sessionIsCurrent(id: number, version: number) {
  const account = await getDatabase().query.users.findFirst({
    columns: { sessionVersion: true },
    where: eq(users.id, id),
  });
  return account?.sessionVersion === version;
}
