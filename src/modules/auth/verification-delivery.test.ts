import { beforeEach, expect, it, vi } from "vite-plus/test";
import { smtpMailbox, safeSmtpDiagnostic } from "./mail";
import { sendCode } from "./verification-code";
import { getRedis } from "@/infrastructure/redis";
import { deliverVerificationEmail, smtpConfig } from "./mail";

vi.mock("@/infrastructure/redis", () => ({ getRedis: vi.fn() }));
vi.mock("./mail", async (importOriginal) => {
  const real = await importOriginal<typeof import("./mail")>();
  return { ...real, smtpConfig: vi.fn(), deliverVerificationEmail: vi.fn() };
});
const evaluate = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getRedis).mockReturnValue({ eval: evaluate } as unknown as ReturnType<typeof getRedis>);
  vi.mocked(smtpConfig).mockReturnValue({
    host: "smtp.example.invalid",
    port: 587,
    secure: false,
    requireTLS: true,
    from: { address: "mail@example.invalid" },
    auth: undefined,
  });
});
it.each([
  "MiShop",
  "name@",
  "name@example.com\r\nBcc:bad@example.com",
  "name@example.com,other@example.com",
  "Some <name@example.com>, Other <other@example.com>",
  "<name@example.com>",
  "Display; alias <name@example.com>",
])("拒绝无效或多地址发信人 %s", (raw) => expect(smtpMailbox(raw)).toBeNull());
it("发信人仅解析唯一邮箱及可选显示名", () => {
  expect(smtpMailbox("  MiShop <sender@example.invalid>  ")).toEqual({
    name: "MiShop",
    address: "sender@example.invalid",
  });
  expect(smtpMailbox("sender@example.invalid")).toEqual({ address: "sender@example.invalid" });
});
it("SMTP 诊断不含地址、验证码、凭证或任意错误字符串", () => {
  expect(
    safeSmtpDiagnostic({
      code: "EENVELOPE",
      command: "MAIL FROM:<secret@example.invalid>",
      responseCode: 550,
      response: "sensitive",
      message: "secret",
    }),
  ).toEqual({ code: "EENVELOPE", stage: "MAIL", responseCode: 550 });
  expect(
    safeSmtpDiagnostic({
      code: "secret",
      command: "secret@example.invalid",
      responseCode: "secret",
    }),
  ).toEqual({ code: "UNKNOWN", stage: "UNKNOWN", responseCode: undefined });
});
it("发信配置无效不产生 Redis 冷却", async () => {
  vi.mocked(smtpConfig).mockReturnValue(null);
  expect(await sendCode("x@example.invalid", "signup")).toEqual({
    success: false,
    message: "邮箱发送服务未配置或发信邮箱格式错误",
  });
  expect(getRedis).not.toHaveBeenCalled();
  expect(deliverVerificationEmail).not.toHaveBeenCalled();
});
it.each([
  ["pending", "正在发送"],
  ["failed", "上次发送失败"],
  ["sent", "验证码已发送"],
  ["cooldown", "重试间隔"],
])("不同冷却原因 %s", async (status, label) => {
  evaluate.mockResolvedValueOnce(status);
  const result = await sendCode("x@example.invalid", "login");
  expect(result.success).toBe(false);
  expect(result.message).toContain(label);
  expect(deliverVerificationEmail).not.toHaveBeenCalled();
});
it.each([true, false])("真正发信结果 %s 决定状态，完成必须匹配本次发送凭据", async (delivered) => {
  evaluate.mockResolvedValueOnce("reserved").mockResolvedValueOnce(1);
  vi.mocked(deliverVerificationEmail).mockResolvedValueOnce(delivered);
  const result = await sendCode("x@example.invalid", "reset");
  expect(result.success).toBe(delivered);
  expect(evaluate.mock.calls[1]).toEqual([
    expect.stringContaining("'pending:'..ARGV[1]"),
    2,
    "auth:cooldown:x@example.invalid",
    "auth:code:reset:x@example.invalid",
    evaluate.mock.calls[0][4],
    delivered ? "sent" : "failed",
    delivered ? expect.stringMatching(/^\d{6}$/) : "",
  ]);
});
