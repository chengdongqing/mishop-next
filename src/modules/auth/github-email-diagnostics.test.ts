import { vi, it, expect } from "vite-plus/test";
import { getRedis } from "@/infrastructure/redis";
import { recordGithubEmailStatus } from "./github-email-diagnostics";
import { fetchGithubEmailOutcome } from "./github-email";
vi.mock("@/infrastructure/redis", () => ({ getRedis: vi.fn() }));
it("只在开发态记录短期白名单原因与数字状态，生产不留数据", async () => {
  const set = vi.fn(async () => "OK");
  vi.mocked(getRedis).mockReturnValue({ set } as unknown as ReturnType<typeof getRedis>);
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    vi.stubEnv("NODE_ENV", "production");
    await recordGithubEmailStatus(7, "email_already_used");
    expect(getRedis).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "development");
    await recordGithubEmailStatus(7, "missing_email_scope", 403);
    expect(set).toHaveBeenCalledWith(
      "auth:github-email-status:7",
      '{"reason":"missing_email_scope","status":403}',
      "EX",
      600,
    );
    await recordGithubEmailStatus(7, "bound");
    expect(set).toHaveBeenCalledWith("auth:github-email-status:7", '{"reason":"bound"}', "EX", 600);
    await recordGithubEmailStatus(7, "unexpected token" as never);
    expect(set).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllEnvs();
    info.mockRestore();
  }
});
it("诊断不携带 provider body、地址或token", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("fixture confidential data", { status: 403 })),
  );
  try {
    expect(await fetchGithubEmailOutcome("fixture-token", "read:user")).toEqual({
      email: null,
      reason: "missing_email_scope",
      status: 403,
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
