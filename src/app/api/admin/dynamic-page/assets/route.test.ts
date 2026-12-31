import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { GET } from "./route";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readFile } from "node:fs/promises";
vi.mock("@/modules/admin/catalog", () => ({ requireCatalogReader: vi.fn() }));
vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => vi.unstubAllEnvs());
it("compiler assets require both catalog grants also in production", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.mocked(requireCatalogReader).mockResolvedValue({
    canReadCatalog: true,
    canEditCatalog: false,
  } as Awaited<ReturnType<typeof requireCatalogReader>>);
  expect((await GET()).status).toBe(403);
  expect(readFile).not.toHaveBeenCalled();
});
it("only returns JSON assets, not a separate executable HTML editor", async () => {
  vi.mocked(requireCatalogReader).mockResolvedValue({
    canReadCatalog: true,
    canEditCatalog: true,
  } as Awaited<ReturnType<typeof requireCatalogReader>>);
  vi.mocked(readFile).mockResolvedValue(
    '{"compiler":"fixed","runtime":"fixed","samples":{"watch":"fixed","speaker":"fixed","fragrance":"fixed","xiaomi":"fixed","iphone":"fixed","yu7":"fixed"},"theme":"fixed"}' as never,
  );
  const result = await GET();
  expect(result.status).toBe(200);
  expect(result.headers.get("Content-Type")).toContain("application/json");
  expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  expect(result.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await result.json()).toMatchObject({ compiler: "fixed" });
});
