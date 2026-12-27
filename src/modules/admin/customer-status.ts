import { authMutation } from "@/modules/auth/session-cache";
import { z } from "zod";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, users, customerStatusEvents } from "@/lib/schema";
import { eq, sql } from "drizzle-orm";
import { Result } from "@/lib/result";

const change = z.object({
  id: z.number().int().positive().safe(),
  expected: z.boolean(),
  reason: z.string().trim().min(2).max(240),
});
export async function changeCustomerStatus(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = change.safeParse(input);
  if (!parsed.success) return Result.fail("请填写有效的处理原因");
  const { id, expected, reason } = parsed.data;
  if (id === actorId) return Result.fail("不能禁用当前管理账号");
  try {
    return await authMutation(getDatabase(), async (tx, fence) => {
      const [grant] = await tx
        .select({ allowed: adminReaders.canManageCustomers })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有客户账号管理权限");
      const [admin] = await tx
        .select({ id: adminReaders.userId })
        .from(adminReaders)
        .where(eq(adminReaders.userId, id))
        .for("share");
      if (admin) return Result.fail("后台管理员请通过系统管理处理");
      const [account] = await tx
        .select({ enabled: users.enabled })
        .from(users)
        .where(eq(users.id, id))
        .for("update");
      if (!account || account.enabled !== expected)
        return Result.fail("账号状态已变化，请刷新后重试");
      await fence(id);
      await tx
        .update(users)
        .set({ enabled: !expected, sessionVersion: sql`${users.sessionVersion}+1` })
        .where(eq(users.id, id));
      await tx.insert(customerStatusEvents).values({
        userId: id,
        actorId,
        enabled: !expected,
        reason,
        action: "status_change",
        createdAt: new Date(),
      });
      return Result.ok<void>();
    });
  } catch {
    return Result.fail("会话服务暂不可用，请稍后重试");
  }
}

const revoke = change.omit({ expected: true });
export async function revokeCustomerSessions(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = revoke.safeParse(input);
  if (!parsed.success) return Result.fail("请填写有效的处理原因");
  const { id, reason } = parsed.data;
  if (id === actorId) return Result.fail("不能强制下线当前管理账号");
  try {
    return await authMutation(getDatabase(), async (tx, fence) => {
      const [grant] = await tx
        .select({ allowed: adminReaders.canRevokeSessions })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有强制下线权限");
      const [admin] = await tx
        .select({ id: adminReaders.userId })
        .from(adminReaders)
        .where(eq(adminReaders.userId, id))
        .for("share");
      if (admin) return Result.fail("后台管理员请通过系统管理处理");
      const [account] = await tx
        .select({ enabled: users.enabled })
        .from(users)
        .where(eq(users.id, id))
        .for("update");
      if (!account || !account.enabled) return Result.fail("账号不存在或已禁用");
      await fence(id);
      await tx
        .update(users)
        .set({ sessionVersion: sql`${users.sessionVersion}+1` })
        .where(eq(users.id, id));
      await tx.insert(customerStatusEvents).values({
        userId: id,
        actorId,
        enabled: account.enabled,
        reason,
        action: "force_logout",
        createdAt: new Date(),
      });
      return Result.ok<void>();
    });
  } catch {
    return Result.fail("会话服务暂不可用，请稍后重试");
  }
}
