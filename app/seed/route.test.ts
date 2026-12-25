import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { GET, POST } from "./route";

const { initialize } = vi.hoisted(() => ({ initialize: vi.fn() }));
vi.mock("./initialize", () => ({
  initializeLocalDatabase: initialize,
  InitializationError: Error,
}));
const token = "fixture-token-with-at-least-32-characters";
const request = (authorization?: string) =>
  new Request("http://localhost:3000/seed", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("local initializer route", () => {
  it("never mutates from GET, and hides production routes", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(GET().status).toBe(200);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MISHOP_SEED_TOKEN", token);
    expect(GET().status).toBe(404);
    expect((await POST(request(`Bearer ${token}`))).status).toBe(404);
    expect(initialize).not.toHaveBeenCalled();
  });

  it("requires an explicitly configured, matching bearer token", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MISHOP_SEED_TOKEN", "");
    expect((await POST(request())).status).toBe(404);
    vi.stubEnv("MISHOP_SEED_TOKEN", "short-token");
    expect((await POST(request("Bearer short-token"))).status).toBe(404);
    vi.stubEnv("MISHOP_SEED_TOKEN", token);
    expect((await POST(request())).status).toBe(403);
    expect((await POST(request(`Bearer ${token}x`))).status).toBe(403);
    expect((await POST(request(`Bearer x${token.slice(1)}`))).status).toBe(403);
    expect(initialize).not.toHaveBeenCalled();
    initialize.mockResolvedValue({ status: "initialized", migrationCount: 33 });
    expect(await (await POST(request(`Bearer ${token}`))).json()).toEqual({
      status: "initialized",
      migrationCount: 33,
    });
    expect(initialize).toHaveBeenCalledOnce();
  });
});
