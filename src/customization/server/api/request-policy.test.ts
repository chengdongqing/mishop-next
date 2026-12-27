import { beforeEach, expect, it, vi } from "vite-plus/test";
import { endpoint, readZipBody } from "./request-policy";
const { permission } = vi.hoisted(() => ({ permission: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@pod/server/auth", () => ({
  customizationPermission: permission,
  validOrigin: (r: Request) => r.headers.get("origin") !== "https://other.example",
}));
vi.mock("@pod/server/domain", () => ({ DomainError: class DomainError extends Error {} }));
vi.mock("@pod/server/google-fonts", () => ({
  GoogleFontsError: class GoogleFontsError extends Error {},
}));
vi.mock("@pod/server/music-catalog", () => ({
  MusicCatalogError: class MusicCatalogError extends Error {},
}));
const context = { params: Promise.resolve({}) };
const request = (method = "GET", headers?: Record<string, string>) =>
  new Request("https://shop.example/api/customization/v1/artworks", { method, headers });
beforeEach(() => {
  permission.mockReset();
});
it("legacy public flag cannot bypass host identity or permission", async () => {
  const handler = vi.fn(() => ({ ok: true })),
    route = endpoint(handler, { public: true });
  permission.mockResolvedValue("anonymous");
  expect((await route(request(), context)).status).toBe(401);
  permission.mockResolvedValue("forbidden");
  expect((await route(request(), context)).status).toBe(403);
  expect(handler).not.toHaveBeenCalled();
});
it("reader permitted read only and editors execute mutations; background polling requires edit", async () => {
  const handler = vi.fn(() => ({ ok: true })),
    route = endpoint(handler);
  permission.mockResolvedValue("reader");
  expect((await route(request(), context)).status).toBe(200);
  expect((await route(request("POST"), context)).status).toBe(403);
  expect((await endpoint(handler, { requiresEdit: true })(request(), context)).status).toBe(403);
  permission.mockResolvedValue("editor");
  expect((await route(request("POST"), context)).status).toBe(200);
  expect((await route(request("POST", { origin: "https://other.example" }), context)).status).toBe(
    403,
  );
  expect(handler).toHaveBeenCalledTimes(2);
});
it("private media response never shared-cache public", async () => {
  permission.mockResolvedValue("reader");
  const route = endpoint(
    () => new Response("mock", { headers: { "Cache-Control": "public,max-age=999" } }),
    { public: true },
  );
  const result = await route(request(), context);
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toBe("private, no-store");
});

it("bounds binary bodies using both the declared length and the actual bytes", async () => {
  permission.mockResolvedValue("editor");
  const route = endpoint(
    async ({ request }) => ({ bytes: (await readZipBody(request, 4)).length }),
    { maxBodyBytes: 4 },
  );
  function zip(body: string, contentType = "application/zip", length?: string) {
    return new Request("https://shop.example/api/admin/customization/design-archive", {
      method: "POST",
      headers: {
        "Content-Type": contentType,
        ...(length ? { "Content-Length": length } : {}),
      },
      body,
    });
  }
  expect((await route(zip("1234"), context)).status).toBe(200);
  expect((await route(zip("12345", "application/zip", "4"), context)).status).toBe(413);
  expect((await route(zip("1234", "application/zip", "5"), context)).status).toBe(413);
  expect((await route(zip("1234", "text/plain"), context)).status).toBe(415);
});
