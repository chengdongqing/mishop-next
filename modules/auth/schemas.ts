import { z } from "zod";
import { PHONE_REGEX, PASSWORD_REGEX, VERIFICATION_CODE_REGEX } from "@/lib/regex";

export const phone = z.string().regex(PHONE_REGEX, "请输入正确的手机号");
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("请输入正确的邮箱"));
export const password = z.string().regex(PASSWORD_REGEX, "密码必须是 6-20 位字母和数字组合");
export const verificationCode = z.string().regex(VERIFICATION_CODE_REGEX, "验证码错误");
export const passwordLogin = z.object({
  identifier: email,
  password,
});
export const legacyPasswordLogin = z.object({ identifier: phone, password });
export const emailLogin = z.object({ email, verificationCode });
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
