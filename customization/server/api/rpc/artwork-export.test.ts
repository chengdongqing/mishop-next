import { expect, it, vi } from "vite-plus/test";
import { invokeRpc } from "./policy";
import { getArtworkExport } from "./artworks";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), runDomain: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3000", origin: "http://localhost:3000" }),
}));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mocks.permission }));
vi.mock("@pod/server/api/operations", () => ({
  runDomain: mocks.runDomain,
  importArtwork: vi.fn(),
}));
vi.mock("@pod/server/domain", () => ({ DomainError: class extends Error {} }));
vi.mock("@pod/server/google-fonts", () => ({ GoogleFontsError: class extends Error {} }));
vi.mock("@pod/server/music-catalog", () => ({ MusicCatalogError: class extends Error {} }));

it("exports the same complete JSON document through guarded RPC, never a download URL", async () => {
  const doc = {
    id: 17,
    name: "测试",
    width: 400,
    high: 300,
    templates: [{ layers: [] }],
    thumb_image: "/api/customization/media/key",
  };
  mocks.permission.mockResolvedValue("reader");
  mocks.runDomain.mockResolvedValue(doc);
  const response = await invokeRpc(getArtworkExport, "read", { params: { id: 17 } });
  expect(response).toEqual({
    ok: true,
    data: { name: "artwork-17.json", content: JSON.stringify(doc, null, 2) },
  });
  expect(mocks.runDomain).toHaveBeenCalledExactlyOnceWith(
    "custom_template",
    "read",
    { id: 17 },
    true,
  );
  mocks.runDomain.mockClear();
  mocks.permission.mockResolvedValue("anonymous");
  expect(await invokeRpc(getArtworkExport, "read", { params: { id: 17 } })).toMatchObject({
    ok: false,
    error: { code: "UNAUTHORIZED" },
  });
  expect(mocks.runDomain).not.toHaveBeenCalled();
});
