import { revokeRealtimeIdentity } from "@/infrastructure/realtime";
import { permissionFields } from "./permission-fields";
import { inArray, and, count, desc, eq, or, sql } from "drizzle-orm";
import { forbidden, redirect, notFound } from "next/navigation";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { phone, password } from "@/modules/auth/schemas";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import {
  adminPermissionEvents,
  adminReaders,
  users,
  adminRoles,
  roleMembers,
  roleEvents,
} from "@/lib/schema";
import { Result } from "@/lib/result";
import { maskPhone } from "@/lib/utils";
import {
  permissions,
  emptyPermissions,
  combineRoles,
  validGrant,
  type Permissions,
  type PermissionKey,
} from "./admin-permissions";
const fields = permissionFields;
const allFields = { ...fields, canManageAdministrators: adminReaders.canManageAdministrators };
const identity = {
  id: users.id,
  name: users.name,
  phone: users.phone,
  email: users.email,
  enabled: users.enabled,
};
export async function requireOwner(path = "/admin/system/admins") {
  const id = await currentUserId();
  if (!id) redirect("/auth/signin?callback=" + encodeURIComponent(path));
  const [owner] = await getDatabase()
    .select(allFields)
    .from(adminReaders)
    .where(eq(adminReaders.userId, id));
  if (!owner?.canManageAdministrators) forbidden();
  return id;
}
export type AdministratorSearch = { keyword: string; permission?: PermissionKey | "owner" };
export async function readAdministrators(page = 1, view: AdministratorSearch = { keyword: "" }) {
  const list = await readAdministratorList(page, view);
  const events = await getDatabase()
    .select()
    .from(adminPermissionEvents)
    .orderBy(desc(adminPermissionEvents.id))
    .limit(20);
  return { ...list, events };
}

export async function readAdministratorList(page = 1, view: AdministratorSearch = { keyword: "" }) {
  const actorId = await requireOwner();
  const db = getDatabase();
  const keyword = view.keyword.trim().slice(0, 100),
    size = 20;
  const condition = and(
    view.permission === "owner"
      ? eq(adminReaders.canManageAdministrators, true)
      : view.permission
        ? eq(fields[view.permission], true)
        : undefined,
    keyword
      ? or(
          sql`locate(${keyword},${users.name})>0`,
          sql`locate(${keyword},${users.email})>0`,
          /^\d+$/.test(keyword) && Number.isSafeInteger(Number(keyword))
            ? eq(users.id, Number(keyword))
            : undefined,
        )
      : undefined,
  );
  const [{ total }] = await db
    .select({ total: count() })
    .from(adminReaders)
    .innerJoin(users, eq(adminReaders.userId, users.id))
    .where(condition);
  const current = Math.max(1, Math.min(page, Math.ceil(total / size)));
  const rows = await db
    .select({ ...identity, ...allFields })
    .from(adminReaders)
    .innerJoin(users, eq(adminReaders.userId, users.id))
    .where(condition)
    .orderBy(desc(adminReaders.canManageAdministrators), users.id)
    .limit(size)
    .offset((current - 1) * size);
  const memberships = rows.length
    ? await db
        .select({ userId: roleMembers.userId, roleId: roleMembers.roleId, name: adminRoles.name })
        .from(roleMembers)
        .innerJoin(adminRoles, eq(adminRoles.id, roleMembers.roleId))
        .where(
          inArray(
            roleMembers.userId,
            rows.map((r) => r.id),
          ),
        )
        .orderBy(adminRoles.id)
    : [];
  return {
    actorId,
    roles: await db.select().from(adminRoles).orderBy(adminRoles.id),
    rows: rows.map((row) => ({
      ...row,
      roleNames: memberships.filter((m) => m.userId === row.id).map((m) => m.name),
      roleIds: memberships.filter((m) => m.userId === row.id).map((m) => m.roleId),
      phone: maskPhone(row.phone),
    })),
    total,
    current,
    size,
  };
}
export async function searchAdminCandidates(raw: string) {
  await requireOwner();
  if (typeof raw !== "string") return [];
  const keyword = raw.trim().slice(0, 80);
  if (!keyword) return [];
  const db = getDatabase();
  const rows = await db
    .select({ ...identity, adminId: adminReaders.userId })
    .from(users)
    .leftJoin(adminReaders, eq(users.id, adminReaders.userId))
    .where(
      and(
        eq(users.enabled, true),
        or(sql`locate(${keyword},${users.name}) > 0`, sql`locate(${keyword},${users.email}) > 0`),
      ),
    )
    .limit(12);
  return rows
    .filter((row) => !row.adminId)
    .map(({ id, name, email }) => ({ id, name: name || "未设置昵称", email }));
}
const permissionSchema = z.object(
  Object.fromEntries(permissions.map((p) => [p.key, z.boolean()])) as Record<
    PermissionKey,
    z.ZodBoolean
  >,
);
const ids = z.array(z.number().int().positive()).default([]);
const change = z.object({
  roleIds: ids,
  previousRoleIds: ids,
  targetId: z.number().int().positive().safe(),
  previous: permissionSchema.nullable(),
  next: permissionSchema.nullable(),
  reason: z.string().trim().max(240).optional().default(""),
});
const equal = (a: Permissions | null, b: Permissions | null) =>
  a === null || b === null ? a === b : permissions.every((p) => a[p.key] === b[p.key]);
/** Invalidate only affected live subscriptions after the grant transaction commits.
 * Redis failure cannot roll back the committed grant; sockets have short leases and
 * subsequent authoritative reads always recheck current grants. */
async function revokePermissionSubscriptions(ids: readonly number[]) {
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 16)
    await Promise.allSettled(unique.slice(i, i + 16).map((id) => revokeRealtimeIdentity(id)));
}
export async function changeAdministrator(raw: unknown) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = change.safeParse(raw);
  if (!parsed.success) return Result.fail("请选择权限并填写操作原因");
  const { targetId, previous, next, reason, roleIds, previousRoleIds } = parsed.data;
  if (next === null && reason.length < 2) return Result.fail("删除管理员须填写原因");
  if (targetId === actorId) return Result.fail("不能修改自身管理员权限");
  if (next && !permissions.some((p) => next[p.key])) return Result.fail("请至少选择一项后台权限");
  if (next && !validGrant(next)) return Result.fail("请同时授予对应模块的查看权限");
  const result = await getDatabase().transaction(async (tx) => {
    const [owner] = await tx
      .select(allFields)
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("update");
    if (!owner?.canManageAdministrators) return Result.fail("没有管理员权限管理能力");
    if (next && permissions.some((p) => next[p.key] && !owner[p.key]))
      return Result.fail("不能授予自己不拥有的权限");
    const roles = await tx.select().from(adminRoles).orderBy(adminRoles.id).for("update");
    const selected = roles.filter((r) => roleIds.includes(r.id));
    if (
      roleIds.length &&
      (selected.length !== roleIds.length || !next || !equal(combineRoles(selected), next))
    )
      return Result.fail("角色已变化，请刷新核对");
    const [target] = await tx
      .select(identity)
      .from(users)
      .where(eq(users.id, targetId))
      .for("update");
    if (!target || (next && !target.enabled)) return Result.fail("账号不存在或已禁用");
    const [existing] = await tx
      .select(allFields)
      .from(adminReaders)
      .where(eq(adminReaders.userId, targetId))
      .for("update");
    if (existing?.canManageAdministrators) return Result.fail("超级管理员受保护，不可通过后台修改");
    const actual = existing
      ? (Object.fromEntries(
          permissions.map((p) => [p.key, existing[p.key] === true]),
        ) as Permissions)
      : null;
    if (!equal(previous, actual)) return Result.fail("权限已变化，请刷新核对后再操作");
    const assigned = (
      await tx
        .select()
        .from(roleMembers)
        .where(eq(roleMembers.userId, targetId))
        .orderBy(roleMembers.roleId)
        .for("update")
    ).map((r) => r.roleId);
    if (assigned.join() !== previousRoleIds.join()) return Result.fail("岗位已变化，请刷新核对");
    const roleChange = assigned.join() !== roleIds.toSorted((a, b) => a - b).join();
    if (!roleChange && equal(actual, next)) return Result.fail("权限没有变化");
    if (roleChange) await tx.delete(roleMembers).where(eq(roleMembers.userId, targetId));
    if (next === null) await tx.delete(adminReaders).where(eq(adminReaders.userId, targetId));
    else if (existing)
      await tx.update(adminReaders).set(next).where(eq(adminReaders.userId, targetId));
    else
      await tx
        .insert(adminReaders)
        .values({ userId: targetId, ...emptyPermissions, ...next, canManageAdministrators: false });
    if (roleChange) {
      if (roleIds.length)
        await tx
          .insert(roleMembers)
          .values(roleIds.map((roleId) => ({ roleId, userId: targetId })));
      await tx
        .insert(roleEvents)
        .values({ actorId, targetId, beforeData: assigned, afterData: roleIds });
    }
    await tx.insert(adminPermissionEvents).values({
      actorId,
      targetId,
      reason: reason || (actual ? "编辑管理员权限" : "授予后台权限"),
      beforeData: actual,
      afterData: next,
    });
    return Result.ok();
  });
  if (result.ok && !equal(previous, next)) await revokePermissionSubscriptions([targetId]);
  return result;
}

const create = z.object({
  roleId: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(80),
  phone: phone,
  password: password,
  reason: z.string().trim().max(240).optional().default(""),
  permissions: permissionSchema,
});
export async function createAdministrator(raw: unknown) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = create.safeParse(raw);
  if (!parsed.success) return Result.fail("请填写昵称、有效手机号、6-20位数字字母密码及权限");
  const { name, phone, password, reason, permissions: next } = parsed.data;
  if (!permissions.some((p) => next[p.key])) return Result.fail("请至少选择一项后台权限");
  if (next && !validGrant(next)) return Result.fail("请同时授予对应模块的查看权限");
  const hash = await bcrypt.hash(password, 10);
  try {
    return await getDatabase().transaction(async (tx) => {
      const [owner] = await tx
        .select(allFields)
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("update");
      if (!owner?.canManageAdministrators) return Result.fail("没有管理员权限管理能力");
      if (permissions.some((p) => next[p.key] && !owner[p.key]))
        return Result.fail("不能授予自己不拥有的权限");
      const roleId = parsed.data.roleId;
      if (roleId) {
        const [role] = await tx
          .select()
          .from(adminRoles)
          .where(eq(adminRoles.id, roleId))
          .for("update");
        if (!role || !equal(combineRoles([role]), next))
          return Result.fail("角色已变化，请刷新核对");
      }
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.phone, phone))
        .for("update");
      if (existing) return Result.fail("手机号已注册，请通过已有账号授权");
      const [created] = await tx
        .insert(users)
        .values({
          name,
          phone,
          password: hash,
          enabled: true,
          analyticsOptIn: false,
          sessionVersion: 1,
        })
        .$returningId();
      await tx
        .insert(adminReaders)
        .values({ userId: created.id, ...next, canManageAdministrators: false });
      if (roleId) {
        await tx.insert(roleMembers).values({ userId: created.id, roleId });
        await tx
          .insert(roleEvents)
          .values({ actorId, targetId: created.id, roleId, beforeData: [], afterData: [roleId] });
      }
      await tx.insert(adminPermissionEvents).values({
        actorId,
        targetId: created.id,
        reason: reason || "新增管理员",
        beforeData: null,
        afterData: next,
      });
      return Result.ok(created.id);
    });
  } catch {
    return Result.fail("新增管理员失败，请确认手机号未占用");
  }
}

export async function readAdministratorEditor(id: number) {
  const actorId = await requireOwner();
  const [target] = await getDatabase()
    .select({ ...identity, grant: { ...allFields } })
    .from(users)
    .leftJoin(adminReaders, eq(adminReaders.userId, users.id))
    .where(eq(users.id, id));
  if (!target) notFound();
  if (id === actorId || target.grant?.canManageAdministrators)
    return {
      id: target.id,
      name: target.name ?? "未设置昵称",
      phone: maskPhone(target.phone),
      email: target.email,
      protected: true,
      enabled: target.enabled,
      previous: null,
    };
  const previous = target.grant
    ? (Object.fromEntries(
        permissions.map((p) => [p.key, target.grant?.[p.key] === true]),
      ) as Permissions)
    : null;
  return {
    id: target.id,
    name: target.name ?? "未设置昵称",
    phone: maskPhone(target.phone),
    email: target.email,
    roles: await getDatabase().select().from(adminRoles).orderBy(adminRoles.id),
    roleIds: (
      await getDatabase()
        .select()
        .from(roleMembers)
        .where(eq(roleMembers.userId, id))
        .orderBy(roleMembers.roleId)
    ).map((r) => r.roleId),
    protected: false,
    enabled: target.enabled,
    previous,
  };
}

const mutation = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("delete"),
    id: z.number().int().positive(),
    revision: z.number().int(),
  }),
  z.object({
    action: z.literal("save"),
    expectedMembers: z.number().int().nonnegative().optional(),
    id: z.number().int().positive().optional(),
    revision: z.number().int().optional(),
    name: z.string().trim().min(1).max(64),
    grants: permissionSchema.strict(),
  }),
]);
export async function changeRole(raw: unknown) {
  const actorId = await currentUserId();
  const parsed = mutation.safeParse(raw);
  if (!actorId || !parsed.success) return Result.fail("角色信息无效");
  const input = parsed.data;
  let affected: number[] = [];
  const result = await getDatabase().transaction(async (tx) => {
    const [owner] = await tx
      .select(allFields)
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("update");
    if (!owner?.canManageAdministrators) return Result.fail("仅超级管理员可操作");
    const roles = await tx.select().from(adminRoles).orderBy(adminRoles.id).for("update");
    const before = roles.find((r) => r.id === input.id);
    if (input.id && (!before || before.revision !== input.revision))
      return Result.fail("角色已变化，请刷新重试");
    const members = input.id
      ? await tx
          .select()
          .from(roleMembers)
          .where(eq(roleMembers.roleId, input.id))
          .orderBy(roleMembers.userId)
          .for("update")
      : [];
    if (input.action === "delete") {
      if (members.length) return Result.fail("请先为关联管理员更换岗位或改用自定义权限");
      await tx.delete(adminRoles).where(eq(adminRoles.id, input.id));
      await tx.insert(roleEvents).values({ actorId, roleId: input.id, beforeData: before });
      return Result.ok();
    }
    if (input.id && input.expectedMembers !== members.length)
      return Result.fail("关联成员人数已变化，请刷新后重新确认");
    if (!validGrant(input.grants) || permissions.some((p) => input.grants[p.key] && !owner[p.key]))
      return Result.fail("请核对权限依赖与授权范围");
    if (roles.some((r) => r.id !== input.id && r.name.toLowerCase() === input.name.toLowerCase()))
      return Result.fail("角色名称已存在");
    const after = { name: input.name, grants: input.grants, revision: (before?.revision ?? 0) + 1 };
    const updates = [];
    for (const { userId } of members) {
      const [account] = await tx
        .select(allFields)
        .from(adminReaders)
        .where(eq(adminReaders.userId, userId))
        .for("update");
      if (!account || account.canManageAdministrators) return Result.fail("超级管理员受保护");
      const links = await tx
        .select()
        .from(roleMembers)
        .where(eq(roleMembers.userId, userId))
        .for("update");
      const attached = roles.filter((r) => links.some((l) => l.roleId === r.id));
      if (!equal(account, combineRoles(attached)))
        return Result.fail("管理员权限与岗位不一致，请先核对");
      const next = combineRoles(attached.map((r) => (r.id === input.id ? after : r)));
      if (!validGrant(next) || permissions.some((p) => next[p.key] && !owner[p.key]))
        return Result.fail("关联账号授权超出范围");
      updates.push({ userId, previous: combineRoles(attached), next });
    }
    let roleId = input.id;
    if (roleId) await tx.update(adminRoles).set(after).where(eq(adminRoles.id, roleId));
    else roleId = (await tx.insert(adminRoles).values(after))[0].insertId;
    for (const { userId, previous, next } of updates) {
      await tx.update(adminReaders).set(next).where(eq(adminReaders.userId, userId));
      await tx.insert(adminPermissionEvents).values({
        actorId,
        targetId: userId,
        reason: "角色调整：" + input.name,
        beforeData: previous,
        afterData: next,
      });
    }
    await tx.insert(roleEvents).values({ actorId, roleId, beforeData: before, afterData: after });
    affected = updates
      .filter(({ previous, next }) => !equal(previous, next))
      .map(({ userId }) => userId);
    return Result.ok();
  });
  if (result.ok) await revokePermissionSubscriptions(affected);
  return result;
}
