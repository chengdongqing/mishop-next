import { afterEach, expect, it, vi } from "vite-plus/test";
import { fetchVerifiedGithubEmail, verifiedPrimaryGithubEmail } from "./github-email";
import { bindGithubVerifiedEmail } from "./repository";
import { getDatabase } from "@/infrastructure/database";
import { MySqlDialect } from "drizzle-orm/mysql-core";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it("只选择由 GitHub 认证 API 返回的唯一 verified primary 邮箱", () => {
  const verified = { email: " Owner@Example.invalid ", primary: true, verified: true };
  expect(
    verifiedPrimaryGithubEmail([
      verified,
      { email: "unrelated@example.invalid", primary: false, verified: true },
    ]),
  ).toBe("owner@example.invalid");
  for (const invalid of [
    null,
    {},
    [{ email: "victim@example.invalid", primary: true, verified: false }],
    [{ email: "victim@example.invalid", primary: false, verified: true }],
    [{ email: "victim@example.invalid", primary: "true", verified: true }],
    [verified, { ...verified, email: "second@example.invalid" }],
    [{ ...verified, email: "foo@users.noreply.github.com" }],
    [{ ...verified, email: "bad\r\naddress@example.invalid" }],
  ])
    expect(verifiedPrimaryGithubEmail(invalid)).toBeNull();
});
it("向固定官方端点发送 OAuth token，禁止重定向，缺权限/异常不阻止登录", async () => {
  const mockFetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ email: "verified@example.invalid", primary: true, verified: true }]),
        { status: 200 },
      ),
    )
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockRejectedValueOnce(new Error("fixture"));
  vi.stubGlobal("fetch", mockFetch);
  expect(await fetchVerifiedGithubEmail("fixture-oauth-token")).toBe("verified@example.invalid");
  expect(mockFetch).toHaveBeenCalledWith(
    "https://api.github.com/user/emails",
    expect.objectContaining({
      redirect: "error",
      cache: "no-store",
      headers: expect.objectContaining({ Authorization: "Bearer fixture-oauth-token" }),
    }),
  );
  expect(await fetchVerifiedGithubEmail("fixture-oauth-token")).toBeNull();
  expect(await fetchVerifiedGithubEmail("fixture-oauth-token")).toBeNull();
  expect(await fetchVerifiedGithubEmail(undefined)).toBeNull();
  expect(mockFetch).toHaveBeenCalledTimes(3);
});
it("更新仅限定对应账号且原邮箱从未设置；唯一冲突不会覆盖或合并", async () => {
  const where = vi
    .fn()
    .mockResolvedValueOnce([{ affectedRows: 1 }])
    .mockRejectedValueOnce(Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" }))
    .mockRejectedValueOnce(new Error("unexpected"));
  const set = vi.fn(() => ({ where }));
  const update = vi.fn(() => ({ set }));
  vi.mocked(getDatabase).mockReturnValue({ update } as unknown as ReturnType<typeof getDatabase>);
  await bindGithubVerifiedEmail(7, "verified@example.invalid");
  expect(set).toHaveBeenCalledWith({
    email: "verified@example.invalid",
    emailVerifiedAt: expect.any(Date),
  });
  const query = new MySqlDialect().sqlToQuery(where.mock.calls[0][0]);
  expect(query.sql).toContain("`users`.`id` = ?");
  expect(query.sql).toContain("`users`.`email` is null");
  expect(query.sql).toContain("`users`.`email_verified_at` is null");
  expect(query.params).toContain(7);
  await expect(bindGithubVerifiedEmail(7, "occupied@example.invalid")).resolves.toBe("collision");
  await expect(bindGithubVerifiedEmail(7, "fixture@example.invalid")).rejects.toThrow("unexpected");
});
