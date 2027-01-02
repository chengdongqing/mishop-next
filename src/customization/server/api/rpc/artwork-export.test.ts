import { expect, it, vi } from "vite-plus/test";
import { invokeBusinessRpc } from "./policy";
import { deleteArtwork, getArtworkExport } from "./artworks";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), runDomain: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3000", origin: "http://localhost:3000" }),
}));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mocks.permission }));
vi.mock("@pod/server/api/operations", () => ({
  runDomain: mocks.runDomain,
}));
vi.mock("@pod/server/domain", () => ({ DomainError: class extends Error {} }));
vi.mock("@pod/server/imports/teeinblue-jobs", () => ({
  startTeeinblueJob: vi.fn(),
  listTeeinblueJobs: vi.fn(),
  clearTeeinblueJobHistory: vi.fn(),
}));
vi.mock("@pod/utils/notification", () => ({ notification: undefined }));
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
  const response = await invokeBusinessRpc(getArtworkExport, "read", 17);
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
  expect(await invokeBusinessRpc(getArtworkExport, "read", 17)).toMatchObject({
    ok: false,
    error: { code: "UNAUTHORIZED" },
  });
  expect(mocks.runDomain).not.toHaveBeenCalled();
});

it("the actual design list client sends typed list filters to the named action, preserving domain permissions and bounds", async () => {
  const { fetchArtworkPageable } = await import("../../../services/artwork");
  const { listArtworks, updateArtwork } = await import("../../../services/rpc-actions");
  mocks.permission.mockResolvedValue("reader");
  mocks.runDomain.mockReset();
  mocks.runDomain.mockResolvedValue({
    rows: [{ id: 17, name: "Design", width: 400, high: 300 }],
    total: 1,
  });
  expect(
    (
      await fetchArtworkPageable({
        page: 2,
        limit: 20,
        orderType: "asc",
        orderBy: "createtime",
        status: "1",
      })
    ).data,
  ).toMatchObject({ total: 1, rows: [{ id: 17, name: "Design" }] });
  expect(mocks.runDomain).toHaveBeenLastCalledWith(
    "custom_template",
    "getList",
    { page: 2, limit: 20, orderBy: "createtime", orderType: "asc", status: "1" },
    true,
  );
  mocks.runDomain.mockClear();
  expect(await listArtworks({ page: 0 })).toMatchObject({
    ok: false,
    error: { code: "BAD_REQUEST" },
  });
  expect(await updateArtwork(17, { name: "Unauthorized" })).toMatchObject({
    ok: false,
    error: { code: "FORBIDDEN" },
  });
  expect(mocks.runDomain).not.toHaveBeenCalled();
});

it("reports a product-bound artwork deletion as a conflict while still allowing unbound deletions", async () => {
  mocks.permission.mockResolvedValue("editor");
  mocks.runDomain.mockReset();
  mocks.runDomain.mockRejectedValueOnce(
    Object.assign(new Error("Foreign key constraint"), {
      code: "ER_ROW_IS_REFERENCED_2",
      sqlMessage: "Cannot delete: CONSTRAINT product_customization_artwork_fk",
    }),
  );
  expect(await invokeBusinessRpc(deleteArtwork, "edit", 928)).toMatchObject({
    ok: false,
    error: { code: "CONFLICT", message: "设计仍被商品使用，请先解除商品绑定" },
  });
  mocks.runDomain.mockResolvedValueOnce(true);
  expect(await invokeBusinessRpc(deleteArtwork, "edit", 929)).toEqual({
    ok: true,
    data: { id: 929 },
  });
});
