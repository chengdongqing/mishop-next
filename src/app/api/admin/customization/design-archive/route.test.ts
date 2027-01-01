import { beforeEach, expect, it, vi } from "vite-plus/test";
import { GET, POST } from "./route";
import { designTemplates } from "@pod/contracts/api/design-archive";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({
  permission: vi.fn(),
  userId: vi.fn(),
  redisEval: vi.fn(),
  readFile: vi.fn(),
  exportDesign: vi.fn(),
  importDesign: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@pod/server/auth", () => ({
  customizationPermission: mocks.permission,
  validOrigin: (r: Request) => r.headers.get("origin") !== "https://other.example",
}));
vi.mock("@pod/server/domain", () => ({ DomainError: class DomainError extends Error {} }));
vi.mock("@pod/server/google-fonts", () => ({
  GoogleFontsError: class GoogleFontsError extends Error {},
}));
vi.mock("@pod/server/music-catalog", () => ({
  MusicCatalogError: class MusicCatalogError extends Error {},
}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: mocks.userId }));
vi.mock("@/infrastructure/redis", () => ({ getRedis: () => ({ eval: mocks.redisEval }) }));
vi.mock("@pod/server/portable/design-archive", () => ({
  exportDesignArchiveDownload: mocks.exportDesign,
  importDesignArchive: mocks.importDesign,
}));
vi.mock("node:fs/promises", () => ({ readFile: mocks.readFile }));
const context = { params: Promise.resolve({}) };
const base = "https://shop.example/api/admin/customization/design-archive";
const bytes = Uint8Array.of(80, 75, 3, 4, 42);
const get = (query: string) => GET(new Request(base + query), context);
const post = (query = "", contentType = "application/zip", origin = "https://shop.example") =>
  POST(
    new Request(base + query, {
      method: "POST",
      headers: { "content-type": contentType, origin },
      body: bytes,
    }),
    context,
  );

beforeEach(() => {
  vi.resetAllMocks();
  mocks.permission.mockResolvedValue("editor");
  mocks.userId.mockResolvedValue("user-1");
  mocks.redisEval.mockResolvedValue(1);
  mocks.readFile.mockResolvedValue(Buffer.from(bytes));
  mocks.exportDesign.mockResolvedValue({ name: "测试🎉", bytes });
  mocks.importDesign.mockResolvedValue({ status: "imported" });
});

it("serves only allowlisted templates from a protected bundled path", async () => {
  for (const { slug } of designTemplates) {
    const response = await get("?template=" + slug);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${slug}.zip"`);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(mocks.readFile).toHaveBeenLastCalledWith(
      join(process.cwd(), "src/customization/builtin-templates", slug + ".zip"),
    );
  }
  expect(mocks.exportDesign).not.toHaveBeenCalled();
  expect(mocks.redisEval).toHaveBeenLastCalledWith(
    expect.stringContaining("EXPIRE"),
    1,
    "mishop:design-archive:GET:user-1",
  );
});

it("rejects invalid names, traversal, encoded separators, duplicate or mixed parameters", async () => {
  for (const query of [
    "?template=unknown",
    "?template=../wallet-craft",
    "?template=%2e%2e%2fwallet-craft",
    "?template=wallet-craft.zip",
    "?template=wallet-craft%00",
    "?template=wallet-craft&template=wallet-craft",
    "?template=wallet-craft&artworkId=1",
    "?template=wallet-craft&anything=1",
    "?artworkId=4294967296",
    "?artworkId=1&artworkId=2",
    "",
  ]) {
    expect((await get(query)).status).toBe(400);
  }
  expect(mocks.readFile).not.toHaveBeenCalled();
  expect(mocks.exportDesign).not.toHaveBeenCalled();
  expect(mocks.redisEval).not.toHaveBeenCalled();
});

it("checks editor permission, login and shared GET rate limit before reading any archive", async () => {
  for (const permission of ["anonymous", "forbidden", "reader"]) {
    mocks.permission.mockResolvedValue(permission);
    expect((await get("?template=wallet-craft")).status).toBe(
      permission === "anonymous" ? 401 : 403,
    );
  }
  mocks.permission.mockResolvedValue("editor");
  mocks.userId.mockResolvedValue(undefined);
  expect((await get("?template=wallet-craft")).status).toBe(401);
  mocks.userId.mockResolvedValue("user-1");
  mocks.redisEval.mockResolvedValue(5);
  expect((await get("?template=wallet-craft")).status).toBe(429);
  expect((await get("?artworkId=1")).status).toBe(429);
  expect(mocks.readFile).not.toHaveBeenCalled();
  expect(mocks.exportDesign).not.toHaveBeenCalled();
});

it("responds safely for missing or empty bundled archives", async () => {
  mocks.readFile.mockRejectedValueOnce(
    Object.assign(new Error("secret local path"), { code: "ENOENT" }),
  );
  const response = await get("?template=wallet-craft");
  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain("secret local path");
  mocks.readFile.mockResolvedValueOnce(Buffer.alloc(0));
  expect((await get("?template=wallet-craft")).status).toBe(503);
});

it("preserves existing artworkId export and the authenticated ZIP POST contract", async () => {
  const exported = await get("?artworkId=1");
  expect(exported.status).toBe(200);
  expect(exported.headers.get("content-disposition")).toContain("filename*=UTF-8''");
  expect(mocks.exportDesign).toHaveBeenCalledWith(1);
  expect(mocks.readFile).not.toHaveBeenCalled();
  expect((await post("?template=wallet-craft")).status).toBe(400);
  expect((await post("", "text/plain")).status).toBe(415);
  expect((await post("", "application/zip", "https://other.example")).status).toBe(403);
  const imported = await post();
  expect(imported.status).toBe(200);
  expect(mocks.importDesign).toHaveBeenCalledOnce();
  expect(mocks.importDesign).toHaveBeenCalledWith(bytes);
  expect(mocks.redisEval).toHaveBeenLastCalledWith(
    expect.stringContaining("EXPIRE"),
    1,
    "mishop:design-archive:POST:user-1",
  );
});
