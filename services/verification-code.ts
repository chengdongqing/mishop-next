"use server";
import { requireUserId } from "@/modules/auth/session";
import { phone, email } from "@/modules/auth/schemas";
import { sendCode } from "@/modules/auth/verification-code";
import { getLocale } from "next-intl/server";
import type { ActionState } from "@/types/common";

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
