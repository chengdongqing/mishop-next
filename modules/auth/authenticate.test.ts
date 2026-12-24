import { it, expect, vi, beforeEach } from "vite-plus/test";
import bcrypt from "bcryptjs";
import { authenticateWithPassword, authenticateWithSms } from "./authenticate";
import { findPasswordAccount, findOrCreatePhoneAccount, findDisabledReason } from "./repository";
import { consumeCode } from "./verification-code";
import { userId } from "./schemas";
import { loginDestination } from "./redirect";

vi.mock("./repository", () => ({
  findPasswordAccount: vi.fn(),
  findOrCreatePhoneAccount: vi.fn(),
  findDisabledReason: vi.fn(),
}));
vi.mock("./verification-code", () => ({ consumeCode: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
const phone = "13800000000";
const account = { id: 7, sessionVersion: 3, enabled: true };
it("不能只凭用户对象登录", async () => {
  expect(await authenticateWithPassword(account)).toBeNull();
  expect(await authenticateWithSms(account)).toBeNull();
  expect(findPasswordAccount).not.toHaveBeenCalled();
  expect(findOrCreatePhoneAccount).not.toHaveBeenCalled();
});
it("密码必须匹配数据库记录，只返回服务端确认的身份", async () => {
  vi.mocked(findPasswordAccount).mockResolvedValue({
    ...account,
    password: await bcrypt.hash("test1234", 4),
  });
  expect(await authenticateWithPassword({ identifier: phone, password: "other1234" })).toBeNull();
  expect(
    await authenticateWithPassword({
      identifier: phone,
      password: "test1234",
      id: 22,
      sessionVersion: 10,
    }),
  ).toEqual({ id: "7", sessionVersion: 3 });
});
it("短信验证通过后才查询或创建账号", async () => {
  const input = { phone, verificationCode: "123456" };
  vi.mocked(consumeCode).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(findOrCreatePhoneAccount).mockResolvedValue(account);
  expect(await authenticateWithSms(input)).toBeNull();
  expect(findOrCreatePhoneAccount).not.toHaveBeenCalled();
  expect(await authenticateWithSms(input)).toEqual({ id: "7", sessionVersion: 3 });
  expect(consumeCode).toHaveBeenCalledWith(phone, "login", "123456");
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
  expect(await authenticateWithPassword({ identifier: phone, password: "wrong123" })).toBeNull();
  expect(findDisabledReason).not.toHaveBeenCalled();
  await expect(
    authenticateWithPassword({ identifier: phone, password: "test1234" }),
  ).rejects.toMatchObject({ code: "account_disabled", reason: "违反商城规则" });
  vi.mocked(consumeCode).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(findOrCreatePhoneAccount).mockResolvedValue({ ...account, enabled: false });
  const input = { phone, verificationCode: "123456" };
  expect(await authenticateWithSms(input)).toBeNull();
  await expect(authenticateWithSms(input)).rejects.toMatchObject({
    code: "account_disabled",
    reason: "违反商城规则",
  });
});
