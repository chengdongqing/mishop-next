import { beforeEach, expect, it, vi } from "vite-plus/test";
import { modifyAccount, modifyProfile } from "./users";
const fake = vi.hoisted(() => ({
  consume: vi.fn(),
  count: vi.fn(),
  write: vi.fn(),
  find: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/modules/auth/session", () => ({
  requireUserId: async () => 7,
  currentUserId: async () => 7,
}));
vi.mock("@/auth", () => ({ signOut: vi.fn() }));
vi.mock("@/modules/auth/verification-code", () => ({ consumeCode: fake.consume }));
vi.mock("next/cache", () => ({ revalidatePath: fake.revalidate }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    $count: fake.count,
    update: () => ({ set: () => ({ where: fake.write }) }),
    query: { users: { findFirst: fake.find } },
  }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  fake.consume.mockResolvedValue(true);
  fake.count.mockResolvedValue(0);
});
function account() {
  const form = new FormData();
  form.set("type", "email");
  form.set("account", " NEW@EXAMPLE.TEST ");
  form.set("verificationCode", "123456");
  return form;
}
it("rejects malformed fields before consuming OTP or accessing profile data", async () => {
  const form = account();
  form.set("verificationCode", new File(["123456"], "code.txt"));
  expect(await modifyAccount({}, form)).toEqual({ success: false, message: "验证码错误" });
  expect(fake.consume).not.toHaveBeenCalled();
  const profile = new FormData();
  profile.set("name", "FixtureName");
  profile.set("gender", "unknown");
  expect((await modifyProfile({}, profile)).errors?.gender).toBeTruthy();
  profile.set("name", new File(["FixtureName"], "name.txt"));
  expect((await modifyProfile({}, profile)).errors?.name).toBeTruthy();
  expect(fake.find).not.toHaveBeenCalled();
});
it("returns a safe conflict when a concurrent account update wins the unique DB constraint", async () => {
  fake.write.mockRejectedValueOnce(
    new Error("query with private values", {
      cause: new Error("wrap", { cause: { code: "ER_DUP_ENTRY" } }),
    }),
  );
  expect(await modifyAccount({}, account())).toEqual({ success: false, message: "该邮箱已被注册" });
  expect(fake.consume).toHaveBeenCalledWith("new@example.test", "change-7", "123456");
  expect(fake.revalidate).not.toHaveBeenCalled();
  fake.write.mockResolvedValueOnce([{ affectedRows: 0 }]);
  expect((await modifyAccount({}, account())).success).toBe(false);
  fake.write.mockResolvedValueOnce([{ affectedRows: 1 }]);
  expect((await modifyAccount({}, account())).success).toBe(true);
  expect(fake.revalidate).toHaveBeenCalledWith("/account");
});
