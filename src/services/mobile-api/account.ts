import "server-only";
import { z } from "zod";
import {
  email,
  password,
  verificationCode,
  passwordLogin,
  emailLogin,
} from "@/modules/auth/schemas";
import { authenticateWithEmail, authenticateWithPassword } from "@/modules/auth/authenticate";
import { sendCode } from "@/modules/auth/verification-code";
import { DisabledAccountError } from "@/modules/auth/disabled-account";
import { revokeSignedSession } from "@/modules/auth/device-sessions";
import { getUserInfo, modifyProfile, countStats } from "@/services/users";
import { signup, resetPassword } from "@/services/auth";
import { uploadAvatar } from "@/services/avatar-upload";
import { boundedMultipart, imageFile } from "./multipart";
import { GenderType } from "@/enums/user";
import { mobilePrincipal } from "@/modules/mobile-api/context";
import { admitted } from "@/modules/mobile-api/admission";
import { issueRefresh } from "@/modules/mobile-api/refresh";
import { sessionMode, deliverSession } from "./session-mode";
import { refreshLogout } from "./refresh";
import { registerMobileLogin } from "@/modules/mobile-api/token";
import { api, ApiError, privateApi, json, form, empty, result } from "./http";

const agreement = { agreed: z.literal(true), timezone: z.string().max(80).optional() };
const passwordInput = passwordLogin.extend(agreement).strict();
const emailInput = emailLogin.extend(agreement).strict();

async function limit(scope: string, key: string, max = 8, seconds = 300) {
  // No trust in caller-supplied forwarded IP headers. An aggregate bound also
  // protects bcrypt/email/Redis against credential-stuffing across identities.
  if (
    !(await admitted(scope + ":all", "all", 120, 60)) ||
    !(await admitted(scope, key, max, seconds))
  )
    throw new ApiError(429, "rate_limited", "请稍后重试");
}
export async function finishMobileLogin(
  request: Request,
  identity: Awaited<ReturnType<typeof authenticateWithPassword>>,
  method: "password" | "email-code" | "oauth-handoff" | "qr-mobile",
  timezone?: string,
  sourceSessionId?: string,
) {
  if (!identity) throw new ApiError(401, "invalid_credentials", "账号或登录凭据错误");
  const mode = sessionMode(request);
  const registration = await registerMobileLogin(
    request,
    identity,
    method,
    timezone,
    sourceSessionId,
    mode,
  );
  if (!registration) throw new ApiError(503, "session_unavailable");
  const { principal, ...access } = registration;
  try {
    const user = await mobilePrincipal.run(principal, getUserInfo);
    if (!user) throw new ApiError(401, "authentication_required");
    if (!mode) return { ...access, user };
    const refresh = await issueRefresh(principal, mode);
    return { ...(await deliverSession(request, mode, { ...access, ...refresh })), user };
  } catch (error) {
    await revokeSignedSession(principal.userId, principal.version, { sid: principal.sessionId });
    throw error;
  }
}
export const loginPost = api(async (request) => {
  const input = await json(request, passwordInput);
  await limit("password", input.identifier);
  try {
    return await finishMobileLogin(
      request,
      await authenticateWithPassword(input),
      "password",
      input.timezone,
    );
  } catch (e) {
    if (e instanceof DisabledAccountError) throw new ApiError(403, "account_disabled");
    throw e;
  }
});
export const emailLoginPost = api(async (request) => {
  const input = await json(request, emailInput);
  await limit("email_login", input.email);
  try {
    return await finishMobileLogin(
      request,
      await authenticateWithEmail(input),
      "email-code",
      input.timezone,
    );
  } catch (e) {
    if (e instanceof DisabledAccountError) throw new ApiError(403, "account_disabled");
    throw e;
  }
});
export const emailCodePost = api(async (request) => {
  const input = await json(
    request,
    z.strictObject({
      email,
      purpose: z.enum(["login", "signup", "reset"]).default("login"),
      locale: z.enum(["zh-CN", "zh-TW", "en", "ar"]).optional(),
    }),
  );
  await limit("email_send", input.email, 4, 300);
  const result = await sendCode(input.email, input.purpose, input.locale);
  if (!result.success) throw new ApiError(409, "verification_unavailable", result.message);
  return { ok: true };
});
const registerSchema = z.strictObject({
  email,
  password,
  verificationCode,
  confirmPassword: password,
  agreed: z.literal(true),
  analyticsOptIn: z.boolean().optional(),
});
export const signupPost = api(async (request) => {
  const data = await json(request, registerSchema);
  await limit("signup", data.email);
  const outcome = await signup({}, form(data));
  if (!outcome.success)
    throw new ApiError(400, "signup_failed", outcome.message ?? "无法注册，请检查填写内容");
  return { ok: true };
});
export const resetPost = api(async (request) => {
  const data = await json(
    request,
    z.strictObject({ identifier: email, password, confirmPassword: password, verificationCode }),
  );
  await limit("password_reset", data.identifier);
  const outcome = await resetPassword({}, form({ ...data, type: "email" }));
  if (!outcome.success)
    throw new ApiError(
      400,
      "password_reset_failed",
      outcome.message ?? "无法重置密码，请检查填写内容",
    );
  return { ok: true };
});
const legacyLogout = privateApi(async (request, _params, principal) => {
  await json(request, empty);
  if (
    !principal ||
    !(await revokeSignedSession(principal.userId, principal.version, { sid: principal.sessionId }))
  )
    throw new ApiError(503, "session_revoke_unavailable");
  if (!request.headers.has("authorization")) {
    const { signOut } = await import("@/auth");
    await signOut({ redirect: false });
  }
  return { ok: true };
});
export function logoutPost(request: Request) {
  return request.headers.has("x-mishop-session") ? refreshLogout(request) : legacyLogout(request);
}
export const meGet = privateApi(async () => {
  const user = await getUserInfo();
  if (!user) throw new ApiError(401, "authentication_required");
  return { user };
});
export const statsGet = privateApi(async () => ({ stats: await countStats() }));
export const mePatch = privateApi(async (request) => {
  const { name, gender, avatarUrl } = await json(
    request,
    z.strictObject({
      name: z.string().trim().min(2).max(16),
      gender: z.enum(GenderType).nullable().optional(),
      avatarUrl: z.string().max(255).optional(),
    }),
  );
  const current = await getUserInfo();
  if (!current) throw new ApiError(401, "authentication_required");
  const outcome = await modifyProfile(
    {},
    form({ name, gender: gender ?? current.gender, avatarUrl: avatarUrl ?? current.avatarUrl }),
  );
  if (!outcome.success) throw new ApiError(400, "profile_invalid", outcome.message);
  return { user: await getUserInfo() };
});

export const avatarPost = privateApi(async (request, _params, principal) => {
  if (!principal || !(await admitted("avatar-upload", String(principal.userId), 6, 60)))
    throw new ApiError(429, "rate_limited");
  const multipart = await boundedMultipart(request, 5 * 1024 * 1024 + 64 * 1024);
  if ([...multipart.keys()].some((key) => key !== "file") || multipart.getAll("file").length !== 1)
    throw new ApiError(400, "invalid_multipart");
  const file = imageFile(multipart.get("file"));
  if (file.size > 5 * 1024 * 1024) throw new ApiError(413, "body_too_large");
  return { avatarUrl: result(await uploadAvatar(file)).data };
});
