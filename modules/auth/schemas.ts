import { z } from "zod";
import { EMAIL_REGEX, PHONE_REGEX, PASSWORD_REGEX, VERIFICATION_CODE_REGEX } from "@/lib/regex";

export const phone = z.string().regex(PHONE_REGEX, "请输入正确的手机号");
export const email = z.string().max(50).regex(EMAIL_REGEX, "请输入正确的邮箱");
export const password = z.string().regex(PASSWORD_REGEX, "密码必须是 6-20 位字母和数字组合");
export const verificationCode = z.string().regex(VERIFICATION_CODE_REGEX, "验证码错误");
export const passwordLogin = z.object({
  identifier: z
    .string()
    .refine((v) => phone.safeParse(v).success || email.safeParse(v).success, "请输入手机号或邮箱"),
  password: password,
});
export const smsLogin = z.object({ phone, verificationCode });
export function userId(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export const accountChange = z.discriminatedUnion("type", [
  z.object({ type: z.literal("phoneNumber"), account: phone }),
  z.object({ type: z.literal("email"), account: email }),
]);
export type AccountTypes = z.infer<typeof accountChange>["type"];
