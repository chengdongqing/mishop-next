"use server";
import { publishRealtime } from "@/infrastructure/realtime";

import { authMutation } from "@/modules/auth/session-cache";
import { revokeBrowserSessionBeforeLogout } from "@/modules/auth/logout-token";
import * as authService from "@/auth";
import { getDatabase } from "@/infrastructure/database";
import { PASSWORD_REGEX, VERIFICATION_CODE_REGEX } from "@/lib/regex";
import { users } from "@/lib/schema";
import { consumeCode, sendCode } from "@/modules/auth/verification-code";
import { requireUserId } from "@/modules/auth/session";
import { getLocale } from "next-intl/server";
import { passwordLogin, emailLogin, email, phone } from "@/modules/auth/schemas";
import { DisabledAccountError } from "@/modules/auth/disabled-account";
import { CredentialsSignin } from "next-auth";
import { ActionState } from "@/types/common";
import bcrypt from "bcryptjs";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { loginDestination } from "@/modules/auth/redirect";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getShopT } from "@/i18n/shop/server";
import { chinaLoginConfig, type ChinaProvider } from "@/modules/auth/china-oauth-config";
import { reserveChinaState, secureStateCookie } from "@/modules/auth/china-oauth-state";
import { loginTimezoneCookie, normalizeLoginTimezone } from "@/modules/auth/login-audit-context";

function checked(formData: FormData, name: string) {
  const values = formData.getAll(name);
  return values.length === 1 && values[0] === "1";
}
async function agreementRequired() {
  return { success: false, message: (await getShopT())("shopHome.agreementRequired") };
}

const createUserSchema = z
  .object({
    email,
    password: z.string().regex(PASSWORD_REGEX, "密码必须是 6-20 位字母和数字组合"),
    verificationCode: z.string().regex(VERIFICATION_CODE_REGEX, "验证码错误"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type SignupState = ActionState<{
  email?: string[];
  verificationCode?: string[];
  password?: string[];
  confirmPassword?: string[];
}>;

/**
 * 用户注册
 */
export async function signup(_: SignupState, formData: FormData): Promise<SignupState> {
  if (!checked(formData, "agreed")) return agreementRequired();
  // 校验数据格式
  const validatedFields = createUserSchema.safeParse({
    email: formData.get("email"),
    verificationCode: formData.get("verificationCode"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (validatedFields.error) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { email, password, verificationCode } = validatedFields.data;

  // 校验验证码是否正确
  const verified = await consumeCode(email, "signup", verificationCode);
  if (!verified) {
    return {
      errors: {
        verificationCode: ["验证码错误"],
      },
    };
  }

  // 是否存在账号
  const existing = await accountExists(email);
  if (existing) {
    return {
      errors: {
        email: ["无法注册，请登录或找回密码"],
      },
    };
  }

  // 计算密码哈希
  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    // 保存用户信息
    await getDatabase()
      .insert(users)
      .values({
        email,
        emailVerifiedAt: new Date(),
        password: hashedPassword,
        analyticsOptIn: checked(formData, "analyticsOptIn"),
      });
  } catch {
    return {
      success: false,
      message: "无法注册，请登录或稍后重试",
    };
  }

  await publishRealtime({ topic: "overview" });
  return {
    success: true,
  };
}

/**
 * 是否存在账号
 */
async function accountExists(identifier: string) {
  const existing = await getDatabase().query.users.findFirst({
    columns: { id: true },
    where: eq(users.email, identifier),
  });

  return !!existing;
}

type AuthenticateState = ActionState<{
  identifier?: string[];
  password?: string[];
}>;

/**
 * 邮箱+密码认证
 */
export async function signIn(_: AuthenticateState, formData: FormData): Promise<AuthenticateState> {
  if (!checked(formData, "agreed")) return agreementRequired();
  // 校验数据格式
  const validatedFields = passwordLogin.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });
  if (validatedFields.error) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  try {
    await authService.signIn("password", {
      ...validatedFields.data,
      agreed: "1",
      timezone: formData.get("timezone"),
      redirect: false,
      redirectTo: "/",
    });
    return { success: true };
  } catch (error) {
    if (error instanceof DisabledAccountError)
      return { errors: { password: ["账号已被禁用：" + error.reason] } };
    if (error instanceof CredentialsSignin) return { errors: { password: ["账号或密码错误"] } };
    return { success: false, message: "登录失败，请稍后重试" };
  }
}

type AuthenticateByCodeState = ActionState<{
  email?: string[];
  verificationCode?: string[];
}>;

/**
 * 邮箱+验证码认证
 */
export async function signInByCode(
  _: AuthenticateByCodeState,
  formData: FormData,
): Promise<AuthenticateByCodeState> {
  if (!checked(formData, "agreed")) return agreementRequired();
  // 校验数据格式
  const validatedFields = emailLogin.safeParse({
    email: formData.get("email"),
    verificationCode: formData.get("verificationCode"),
  });
  if (validatedFields.error) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  try {
    await authService.signIn("email-code", {
      ...validatedFields.data,
      agreed: "1",
      timezone: formData.get("timezone"),
      redirect: false,
      redirectTo: "/",
    });
    return { success: true };
  } catch (error) {
    if (error instanceof DisabledAccountError)
      return { errors: { verificationCode: ["账号已被禁用：" + error.reason] } };
    if (error instanceof CredentialsSignin)
      return { errors: { verificationCode: ["验证码错误或已过期"] } };
    return { success: false, message: "登录失败，请稍后重试" };
  }
}

const resetFields = {
  verificationCode: z.string().regex(VERIFICATION_CODE_REGEX, "验证码错误"),
  password: z.string().regex(PASSWORD_REGEX, "密码必须是 6-20 位字母和数字组合"),
  confirmPassword: z.string(),
};
const resetPasswordSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("phone"), identifier: phone, ...resetFields }),
    z.object({ type: z.literal("email"), identifier: email, ...resetFields }),
  ])
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "两次输入的密码不一致",
  });

export type ResetPasswordState = ActionState<{
  identifier?: string[];
  verificationCode?: string[];
  password?: string[];
  confirmPassword?: string[];
}>;

/**
 * 重置密码
 */
export async function resetPassword(
  _: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const validatedFields = resetPasswordSchema.safeParse({
    type: formData.get("type"),
    identifier: formData.get("identifier"),
    verificationCode: formData.get("verificationCode"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (validatedFields.error) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  const { type, identifier, verificationCode, password } = validatedFields.data;

  // 验证码是否正确
  const res = await consumeCode(identifier, "reset", verificationCode);
  if (!res) {
    return {
      errors: {
        verificationCode: ["验证码错误"],
      },
    };
  }

  const condition =
    type === "email"
      ? and(eq(users.email, identifier), isNotNull(users.emailVerifiedAt), eq(users.enabled, true))
      : and(eq(users.phone, identifier), eq(users.enabled, true));

  // 重置密码
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await authMutation(getDatabase(), async (tx, fence) => {
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(condition)
        .for("update");
      if (!account) return { affectedRows: 0 };
      await fence(account.id);
      const [updated] = await tx
        .update(users)
        .set({ password: hash, sessionVersion: sql`${users.sessionVersion}+1` })
        .where(and(eq(users.id, account.id), condition));
      return updated;
    });
    if (!result.affectedRows) return { errors: { verificationCode: ["验证码错误或已过期"] } };
  } catch {
    // Database error details may contain credentials, hashes or account identifiers.
    console.error("重置密码失败");
    return {
      success: false,
      message: "系统错误: 重置密码失败",
    };
  }

  return { success: true };
}

/**
 * 退出登录
 */
export async function signOut(redirect = false) {
  await revokeBrowserSessionBeforeLogout();
  await authService.signOut({
    redirect,
    redirectTo: redirect ? "/" : undefined,
  });
}

async function rememberLoginTimezone(formData: FormData) {
  const timezone = normalizeLoginTimezone(formData.get("timezone"));
  (await cookies()).set(loginTimezoneCookie, timezone ?? "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || process.env.AUTH_URL?.startsWith("https://"),
    path: "/api/auth",
    maxAge: timezone ? 600 : 0,
  });
}

export async function signInWithGithub(formData: FormData) {
  if (!process.env.AUTH_GITHUB_ID?.trim() || !process.env.AUTH_GITHUB_SECRET?.trim())
    redirect("/auth/signin?error=GitHubNotConfigured");
  await rememberLoginTimezone(formData);
  const callback = formData.get("callback");
  await authService.signIn("github", {
    redirectTo: loginDestination(typeof callback === "string" ? callback : null),
  });
}

export async function signInWithGoogle(formData: FormData) {
  if (!process.env.AUTH_GOOGLE_ID?.trim() || !process.env.AUTH_GOOGLE_SECRET?.trim())
    redirect("/auth/signin?error=GoogleNotConfigured");
  await rememberLoginTimezone(formData);
  const callback = formData.get("callback");
  await authService.signIn("google", {
    redirectTo: loginDestination(typeof callback === "string" ? callback : null),
  });
}

async function signInWithChina(provider: ChinaProvider, formData: FormData) {
  const config = chinaLoginConfig(provider);
  if (!config) redirect("/auth/signin?error=ProviderNotConfigured");
  await rememberLoginTimezone(formData);
  const callback = formData.get("callback");
  let target: string;
  try {
    const url: string = await authService.signIn(provider, {
      redirect: false,
      redirectTo: loginDestination(typeof callback === "string" ? callback : null),
    });
    target = await reserveChinaState(config, url, (await cookies()).get(secureStateCookie)?.value);
  } catch {
    redirect("/auth/signin?error=OAuthSignin");
  }
  redirect(target);
}
export async function signInWithWechat(formData: FormData) {
  await signInWithChina("wechat", formData);
}
export async function signInWithAlipay(formData: FormData) {
  await signInWithChina("alipay", formData);
}

export async function sendSmsVerificationCode(
  target: string,
  purpose: "reset" | "change",
): Promise<ActionState> {
  if (!phone.safeParse(target).success) return { success: false, message: "手机号格式错误" };
  if (purpose === "change") return sendCode(target, `change-${await requireUserId()}`);
  if (purpose === "reset") return sendCode(target, purpose);
  return { success: false, message: "验证码用途无效" };
}
export async function sendEmailVerificationCode(
  target: string,
  purpose: "signup" | "login" | "reset" | "change",
): Promise<ActionState> {
  const parsed = email.safeParse(target);
  if (!parsed.success) return { success: false, message: "邮箱格式错误" };
  if (purpose === "change")
    return sendCode(parsed.data, `change-${await requireUserId()}`, await getLocale());
  if (purpose === "reset" || purpose === "signup" || purpose === "login")
    return sendCode(parsed.data, purpose, await getLocale());
  return { success: false, message: "验证码用途无效" };
}
