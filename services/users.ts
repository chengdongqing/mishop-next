"use server";
import { authMutation } from "@/modules/auth/session-cache";
import { currentUserId, requireUserId } from "@/modules/auth/session";

import { signOut } from "@/auth";
import { OrderStatus } from "@/enums/order";
import { GenderType } from "@/enums/user";
import { getDatabase } from "@/infrastructure/database";
import { PASSWORD_REGEX, USERNAME_REGEX, VERIFICATION_CODE_REGEX } from "@/lib/regex";
import { Result } from "@/lib/result";
import {
  adminReaders,
  cartItems,
  favoriteProducts,
  orders,
  shippingAddresses,
  users,
} from "@/lib/schema";
import { maskEmail, maskPhone } from "@/lib/utils";
import { consumeCode } from "@/modules/auth/verification-code";
import { resolveAvatarReference } from "@/modules/media/avatar";
import { accountChange } from "@/modules/auth/schemas";
import { ActionState } from "@/types/common";
import { User } from "@/types/user";
import bcrypt from "bcryptjs";
import { and, eq, isNull, ne, notInArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

/**
 * 获取当前登录的用户信息
 */
export async function getUserInfo(): Promise<User | null> {
  const userId = await currentUserId();
  if (!userId) {
    return null;
  }

  const [user] = await getDatabase()
    .select({
      id: users.id,
      phone: users.phone,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
      name: users.name,
      avatarUrl: users.avatarUrl,
      gender: users.gender,
      analyticsOptIn: users.analyticsOptIn,
      canAccessAdmin: sql<number>`CASE WHEN ${or(
        eq(adminReaders.canManageAdministrators, true),
        eq(adminReaders.canReadOverview, true),
        eq(adminReaders.canReadCatalog, true),
        eq(adminReaders.canReadOrders, true),
        eq(adminReaders.canReadCustomers, true),
        eq(adminReaders.canManageContent, true),
        eq(adminReaders.canManageVideos, true),
        eq(adminReaders.canManageReviews, true),
      )} THEN 1 ELSE 0 END`,
    })
    .from(users)
    .leftJoin(adminReaders, eq(adminReaders.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) {
    return null;
  }

  // 手机号脱敏
  const phone = maskPhone(user.phone);
  // 邮箱脱敏
  const email = user.email ? maskEmail(user.email) : null;

  return {
    id: user.id,
    phone,
    email,
    name: user.name ?? (email || phone || String(user.id)),
    emailVerified: Boolean(user.emailVerifiedAt),
    avatarUrl: user.avatarUrl ?? "/avatar.webp",
    gender: user.gender,
    analyticsOptIn: user.analyticsOptIn,
    canAccessAdmin: Boolean(user.canAccessAdmin),
  };
}

type ModifyProfileState = ActionState<{ name?: string[]; avatarUrl?: string[] }>;

/**
 * 修改个人信息
 */
export async function modifyProfile(
  _: ModifyProfileState,
  formData: FormData,
): Promise<ModifyProfileState> {
  const userId = await requireUserId();

  const name = formData.get("name") as string;
  const gender = formData.get("gender") as GenderType;
  const avatarUrl = formData.get("avatarUrl");

  // 校验用户名格式
  if (!name || !USERNAME_REGEX.test(name)) {
    return {
      errors: { name: ["昵称必须为2~16位的中文、英文或数字"] },
    };
  }

  // 查询旧数据
  const userInfo = await getDatabase().query.users.findFirst({
    columns: {
      avatarUrl: true,
    },
    where: eq(users.id, userId),
  });
  if (!userInfo) return { errors: { avatarUrl: ["avatar_invalid_reference"] } };
  const avatar = await resolveAvatarReference(userId, userInfo.avatarUrl, avatarUrl);
  if (!avatar.ok) return { errors: { avatarUrl: ["avatar_invalid_reference"] } };

  // 执行更新
  await getDatabase()
    .update(users)
    .set({
      name,
      gender,
      avatarUrl: avatar.value,
    })
    .where(eq(users.id, userId));

  // Existing files may still be referenced by accounts or historical commerce
  // data. Deletion needs a separate owner-aware retention/cleanup policy.

  revalidatePath("/account");

  return { success: true };
}

/**
 * 修改前检查账号
 */
export async function checkAccountBeforeModify(
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const userId = await requireUserId();

  const kind = formData.get("type");
  const parsed = accountChange.safeParse({ type: kind, account: formData.get("account") });
  if (!parsed.success)
    return {
      success: false,
      message:
        kind === "phoneNumber"
          ? "手机号格式错误"
          : kind === "email"
            ? "邮箱格式错误"
            : "账号格式错误",
    };
  const { type, account } = parsed.data;

  // 是否已存在该账号
  const exists = await accountExists(account, userId);
  if (exists) {
    return {
      success: false,
      message: `该${type === "phoneNumber" ? "手机号" : "邮箱"}已被注册`,
    };
  }

  return {
    success: true,
  };
}

/**
 * 修改账号
 */
export async function modifyAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = accountChange.safeParse({
    type: formData.get("type"),
    account: formData.get("account"),
  });
  if (!parsed.success) return { success: false, message: "账号格式错误" };
  const { type, account } = parsed.data;
  const verificationCode = formData.get("verificationCode") as string;

  // 检查格式
  if (!account || !verificationCode || !VERIFICATION_CODE_REGEX.test(verificationCode)) {
    return {
      success: false,
      message: "验证码错误",
    };
  }

  const verified = await consumeCode(account, `change-${userId}`, verificationCode);
  if (!verified) {
    return {
      success: false,
      message: "验证码错误",
    };
  }

  // 是否已存在该账号
  const exists = await accountExists(account, userId);
  if (exists) {
    return {
      success: false,
      message: `该${type === "phoneNumber" ? "手机号" : "邮箱"}已被注册`,
    };
  }

  // 执行修改
  await getDatabase()
    .update(users)
    .set({
      phone: type === "phoneNumber" ? account : undefined,
      email: type === "email" ? account : undefined,
      emailVerifiedAt: type === "email" ? new Date() : undefined,
    })
    .where(eq(users.id, userId));

  revalidatePath("/account");

  return {
    success: true,
  };
}

/**
 * 账号是否存在
 */
async function accountExists(account: string, userId: number) {
  const count = await getDatabase().$count(
    users,
    and(ne(users.id, userId), or(eq(users.phone, account), eq(users.email, account))),
  );
  return !!count;
}

const modifyPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "请输入当前密码").max(72),
    password: z.string().regex(PASSWORD_REGEX, "密码必须是 6-20 位字母和数字组合"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type ModifyPasswordState = ActionState<{
  currentPassword?: string[];
  password?: string[];
  confirmPassword?: string[];
}>;

/**
 * 修改密码
 */
export async function modifyPassword(
  _: ModifyPasswordState,
  formData: FormData,
): Promise<ModifyPasswordState> {
  const userId = await requireUserId();

  // 校验密码格式
  const validatedFields = modifyPasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (validatedFields.error) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { password, currentPassword } = validatedFields.data;
  const account = await getDatabase().query.users.findFirst({
    where: eq(users.id, userId),
    columns: { password: true, sessionVersion: true },
  });
  if (!account?.password || !(await bcrypt.compare(currentPassword, account.password)))
    return { errors: { currentPassword: ["当前密码错误"] } };
  const hash = await bcrypt.hash(password, 10);
  let result: { affectedRows: number };
  try {
    result = await authMutation(getDatabase(), async (tx, fence) => {
      const [current] = await tx
        .select({ version: users.sessionVersion, enabled: users.enabled })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (!current?.enabled || current.version !== account.sessionVersion)
        return { affectedRows: 0 };
      await fence(userId);
      const [changed] = await tx
        .update(users)
        .set({ password: hash, sessionVersion: sql`${users.sessionVersion}+1` })
        .where(
          and(
            eq(users.id, userId),
            eq(users.sessionVersion, account.sessionVersion),
            eq(users.enabled, true),
          ),
        );
      return changed;
    });
  } catch {
    return { errors: { currentPassword: ["会话服务暂不可用，请稍后重试"] } };
  }
  if (!result.affectedRows) return { errors: { currentPassword: ["登录状态已变化，请重新登录"] } };
  await signOut({ redirect: false });
  return { success: true };
}

/**
 * 统计用户数量
 */
export async function countStats() {
  const userId = await requireUserId();

  // 查询待支付的订单数量
  const pendingPaymentCountPromise = countOrderByStatus(userId, OrderStatus.PENDING_PAYMENT);
  // 查询待收货的订单数量
  const pendingDeliveryCountPromise = countOrderByStatus(userId, OrderStatus.PENDING_DELIVERY);
  // 查询待评价的订单数量
  const pendingReviewCountPromise = countOrderByStatus(userId, OrderStatus.COMPLETED);
  // 查询喜欢的商品数量
  const favoriteCountPromise = getDatabase().$count(
    favoriteProducts,
    eq(favoriteProducts.userId, userId),
  );

  const [pendingPaymentCount, pendingDeliveryCount, pendingReviewCount, favoriteCount] =
    await Promise.all([
      pendingPaymentCountPromise,
      pendingDeliveryCountPromise,
      pendingReviewCountPromise,
      favoriteCountPromise,
    ]);

  return {
    pendingPaymentCount,
    pendingDeliveryCount,
    pendingReviewCount,
    favoriteCount,
  };
}

function countOrderByStatus(userId: number, status: OrderStatus) {
  return getDatabase().$count(
    orders,
    and(
      eq(orders.userId, userId),
      eq(orders.status, status),
      isNull(orders.buyerHiddenAt),
      status === OrderStatus.COMPLETED ? eq(orders.isReviewed, false) : undefined,
    ),
  );
}

/**
 * 注销账号
 */
export async function deleteUser() {
  const userId = await requireUserId();

  // 查询是否有进行中的订单
  const exist = !!(await getDatabase().query.orders.findFirst({
    where: and(
      eq(orders.userId, userId),
      notInArray(orders.status, [OrderStatus.COMPLETED, OrderStatus.CANCELED]),
    ),
  }));
  if (exist) {
    return Result.fail("您还有进行中的订单，无法注销账号");
  }

  // 尽可能删除用户的个人数据
  try {
    await authMutation(getDatabase(), async (tx, fence) => {
      await fence(userId);
      await tx.delete(users).where(eq(users.id, userId));
      await tx.delete(cartItems).where(eq(cartItems.userId, userId));
      await tx.delete(shippingAddresses).where(eq(shippingAddresses.userId, userId));
      await tx.delete(favoriteProducts).where(eq(favoriteProducts.userId, userId));
    });
  } catch {
    return Result.fail("会话服务暂不可用，请稍后重试");
  }

  // Return the outcome before navigating, so the client can close its confirmation dialog.
  await signOut({ redirect: false });
  return Result.ok();
}
