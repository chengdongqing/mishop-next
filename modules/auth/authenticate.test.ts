import { it, expect, vi, beforeEach } from "vite-plus/test";
import bcrypt from "bcryptjs";
import { authenticateWithPassword, authenticateWithEmail } from "./authenticate";
import { findPasswordAccount, findEmailAccount, findDisabledReason } from "./repository";
import { consumeCode } from "./verification-code";
import { userId } from "./schemas";
import { loginDestination } from "./redirect";

vi.mock("./repository", () => ({
  findPasswordAccount: vi.fn(),
  findEmailAccount: vi.fn(),
  findDisabledReason: vi.fn(),
}));
vi.mock("./verification-code", () => ({ consumeCode: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
const email = "test@example.invalid";
const account = { id: 7, sessionVersion: 3, enabled: true };
it("不能只凭用户对象登录", async () => {
  expect(await authenticateWithPassword(account)).toBeNull();
  expect(await authenticateWithEmail(account)).toBeNull();
  expect(findPasswordAccount).not.toHaveBeenCalled();
  expect(findEmailAccount).not.toHaveBeenCalled();
});
it("密码必须匹配数据库记录，只返回服务端确认的身份", async () => {
  vi.mocked(findPasswordAccount).mockResolvedValue({
    ...account,
    password: await bcrypt.hash("test1234", 4),
  });
  expect(await authenticateWithPassword({ identifier: email, password: "other1234" })).toBeNull();
  expect(
    await authenticateWithPassword({
      identifier: email,
      password: "test1234",
      id: 22,
      sessionVersion: 10,
    }),
  ).toEqual({ id: "7", sessionVersion: 3 });
});
it("邮箱验证通过后才查询已有账号", async () => {
  const input = { email, verificationCode: "123456" };
  vi.mocked(consumeCode).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(findEmailAccount).mockResolvedValue(account);
  expect(await authenticateWithEmail(input)).toBeNull();
  expect(findEmailAccount).not.toHaveBeenCalled();
  expect(await authenticateWithEmail(input)).toEqual({ id: "7", sessionVersion: 3 });
  expect(consumeCode).toHaveBeenCalledWith(email, "login", "123456");
});
it.each([null, undefined, "", "0", "-1", "1.5", "1e3", "9007199254740992"])(
  "拒绝无效用户 ID %s",
  (id) => expect(userId(id)).toBeNull(),
);
it.each(["//example.org", "https://example.org", "/\\example.org", "/a/..//example.org"])(
  "登录后拒绝站外地址 %s",
  (value) => expect(loginDestination(value)).toBe("/"),
);
it("保留站内路径与查询参数", () => expect(loginDestination("/cart?tab=1")).toBe("/cart?tab=1"));

it("仅在正确凭据之后显示禁用原因", async () => {
  vi.mocked(findPasswordAccount).mockResolvedValue({
    ...account,
    enabled: false,
    password: await bcrypt.hash("test1234", 4),
  });
  vi.mocked(findDisabledReason).mockResolvedValue("违反商城规则");
  expect(await authenticateWithPassword({ identifier: email, password: "wrong123" })).toBeNull();
  expect(findDisabledReason).not.toHaveBeenCalled();
  await expect(
    authenticateWithPassword({ identifier: email, password: "test1234" }),
  ).rejects.toMatchObject({ code: "account_disabled", reason: "违反商城规则" });
  vi.mocked(consumeCode).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(findEmailAccount).mockResolvedValue({ ...account, enabled: false });
  const input = { email, verificationCode: "123456" };
  expect(await authenticateWithEmail(input)).toBeNull();
  await expect(authenticateWithEmail(input)).rejects.toMatchObject({
    code: "account_disabled",
    reason: "违反商城规则",
  });
});

it("主登录拒绝手机旧账号，仅旧账号升级可用，邮箱规范化", async () => {
  vi.mocked(findPasswordAccount).mockResolvedValue({
    ...account,
    password: await bcrypt.hash("test1234", 4),
  });
  expect(
    await authenticateWithPassword({ identifier: "13800000000", password: "test1234" }),
  ).toBeNull();
  expect(
    await authenticateWithPassword({ identifier: "13800000000", password: "test1234" }, true),
  ).toEqual({ id: "7", sessionVersion: 3 });
  expect(findPasswordAccount).toHaveBeenCalledWith("13800000000", true);
  expect(
    await authenticateWithPassword({ identifier: " Test@EXAMPLE.INVALID ", password: "test1234" }),
  ).toEqual({ id: "7", sessionVersion: 3 });
  expect(findPasswordAccount).toHaveBeenCalledWith("test@example.invalid", false);
});
it("未注册邮箱验证码不自动注册", async () => {
  vi.mocked(consumeCode).mockResolvedValue(true);
  vi.mocked(findEmailAccount).mockResolvedValue(undefined);
  expect(await authenticateWithEmail({ email, verificationCode: "123456" })).toBeNull();
});
