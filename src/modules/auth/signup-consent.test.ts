import { beforeEach, expect, it, vi } from "vite-plus/test";
import {
  signup,
  signIn,
  signInByCode,
  resetPassword,
  sendEmailVerificationCode,
  sendSmsVerificationCode,
} from "@/services/auth";
const fake = vi.hoisted(() => ({
  signIn: vi.fn(),
  consume: vi.fn(),
  send: vi.fn(),
  requireUser: vi.fn(),
  mutation: vi.fn(),
  find: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
}));
vi.mock("@/auth", () => ({ signIn: fake.signIn }));
vi.mock("@/modules/auth/verification-code", () => ({
  consumeCode: fake.consume,
  sendCode: fake.send,
}));
vi.mock("@/modules/auth/session", () => ({ requireUserId: fake.requireUser }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "zh-CN" }));
vi.mock("@/modules/auth/session-cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./session-cache")>()),
  authMutation: fake.mutation,
}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ query: { users: { findFirst: fake.find } }, insert: fake.insert }),
}));
vi.mock("@/i18n/shop/server", () => ({ getShopT: async () => (key: string) => key }));
function registration(agreement?: string, analytics?: string) {
  const form = new FormData();
  form.set("email", "fixture@example.invalid");
  form.set("password", "FixturePwd123");
  form.set("confirmPassword", "FixturePwd123");
  form.set("verificationCode", "123456");
  if (agreement !== undefined) form.set("agreed", agreement);
  if (analytics !== undefined) form.set("analyticsOptIn", analytics);
  return form;
}
beforeEach(() => {
  vi.resetAllMocks();
  fake.consume.mockResolvedValue(true);
  fake.send.mockResolvedValue({ success: true });
  fake.requireUser.mockResolvedValue(17);
  fake.find.mockResolvedValue(undefined);
  fake.insert.mockReturnValue({ values: fake.values });
  fake.values.mockResolvedValue(undefined);
});
it("registration agreement is mandatory before OTP consumption or data writes", async () => {
  for (const value of [undefined, "0", "true"]) {
    expect((await signup({}, registration(value, "1"))).success).toBe(false);
  }
  const duplicate = registration("1");
  duplicate.append("agreed", "1");
  expect((await signup({}, duplicate)).success).toBe(false);
  expect(fake.consume).not.toHaveBeenCalled();
  expect(fake.insert).not.toHaveBeenCalled();
});
it("experience analytics is strictly opt-in independent of mandatory agreement", async () => {
  for (const [choice, opted] of [
    [undefined, false],
    ["0", false],
    ["true", false],
    ["1", true],
  ] as const) {
    expect((await signup({}, registration("1", choice))).success).toBe(true);
    expect(fake.values).toHaveBeenLastCalledWith(
      expect.objectContaining({ analyticsOptIn: opted }),
    );
  }
  const duplicate = registration("1", "1");
  duplicate.append("analyticsOptIn", "1");
  expect((await signup({}, duplicate)).success).toBe(true);
  expect(fake.values).toHaveBeenLastCalledWith(expect.objectContaining({ analyticsOptIn: false }));
});
it("password and email OTP actions require agreement before calling authentication", async () => {
  const form = registration();
  form.set("identifier", "fixture@example.invalid");
  expect((await signIn({}, form)).success).toBe(false);
  expect((await signInByCode({}, form)).success).toBe(false);
  expect(fake.signIn).not.toHaveBeenCalled();
  form.set("agreed", "1");
  expect((await signIn({}, form)).success).toBe(true);
  expect(fake.signIn).toHaveBeenLastCalledWith(
    "password",
    expect.objectContaining({ agreed: "1" }),
  );
  expect((await signInByCode({}, form)).success).toBe(true);
  expect(fake.signIn).toHaveBeenLastCalledWith(
    "email-code",
    expect.objectContaining({ agreed: "1" }),
  );
});

it("verification actions validate inputs and bind account changes to the current user", async () => {
  expect((await sendEmailVerificationCode("bad", "signup")).success).toBe(false);
  expect((await sendSmsVerificationCode("abc", "reset")).success).toBe(false);
  expect(fake.send).not.toHaveBeenCalled();
  expect(await sendEmailVerificationCode("  User@Example.invalid ", "login")).toEqual({
    success: true,
  });
  expect(fake.send).toHaveBeenLastCalledWith("user@example.invalid", "login", "zh-CN");
  expect(fake.requireUser).not.toHaveBeenCalled();
  expect(await sendEmailVerificationCode("new@example.invalid", "change")).toEqual({
    success: true,
  });
  expect(fake.send).toHaveBeenLastCalledWith("new@example.invalid", "change-17", "zh-CN");
  expect(await sendSmsVerificationCode("13800000000", "change")).toEqual({ success: true });
  expect(fake.send).toHaveBeenLastCalledWith("13800000000", "change-17");
});

it("password reset failure does not log database parameters or password material", async () => {
  const form = registration("1");
  form.set("type", "email");
  form.set("identifier", "fixture@example.invalid");
  fake.mutation.mockRejectedValue(new Error("synthetic private SQL parameter and hash"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect((await resetPassword({}, form)).success).toBe(false);
    expect(log).toHaveBeenCalledExactlyOnceWith("重置密码失败");
  } finally {
    log.mockRestore();
  }
});
