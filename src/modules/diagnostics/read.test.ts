vi.mock("@/infrastructure/config", () => ({
  databaseUrl: () => "mysql://synthetic:unused@127.0.0.1:3306/diagnostics_test",
}));
import { expect, it, vi } from "vite-plus/test";
const { owner, redis, database } = vi.hoisted(() => {
  return {
    owner: vi.fn(),
    redis: vi.fn(() => ({ zrevrangebyscore: vi.fn(async () => []) })),
    database: vi.fn(),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("@/modules/admin/catalog", () => ({ requireAdminPermission: owner }));
vi.mock("@/infrastructure/redis", () => ({ getRedis: redis }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: database }));
import { readDiagnostics, readDiagnosticAudits } from "./read";
it("rejects caller without diagnostic grant before querying either Redis or audit metadata", async () => {
  owner.mockRejectedValue(new Error("forbidden"));
  await expect(readDiagnostics({})).rejects.toThrow("forbidden");
  await expect(readDiagnosticAudits()).rejects.toThrow("forbidden");
  expect(owner).toHaveBeenCalledWith("canReadDiagnostics", "/admin/logs");
  expect(redis).not.toHaveBeenCalled();
  expect(database).not.toHaveBeenCalled();
});
it("allows granted caller and distinguishes temporary storage failure from an empty result", async () => {
  owner.mockResolvedValue(1);
  expect(await readDiagnostics({})).toMatchObject({ available: true, requests: 0, total: 0 });
  redis.mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  expect(await readDiagnostics({})).toMatchObject({ available: false });
});
