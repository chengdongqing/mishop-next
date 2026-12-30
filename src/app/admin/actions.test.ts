import { it, expect, vi } from "vite-plus/test";
const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  revalidate: vi.fn(),
  expire: vi.fn(),
  publish: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/infrastructure/realtime", () => ({ publishRealtime: mocks.publish }));
vi.mock("@/modules/storefront/public-cache", () => ({
  PUBLIC_TAGS: { product: (id: number) => "product:" + id, hotNames: "hot-names" },
  expirePublicTags: mocks.expire,
}));
vi.mock("@/modules/admin/editor", () => ({ saveCatalog: mocks.save }));
vi.mock("@/modules/admin/product-import", () => ({ previewProvidedProduct: vi.fn() }));
vi.mock("@/modules/admin/product-create", () => ({
  importProductDraft: vi.fn(),
  createProductDraft: vi.fn(),
}));
vi.mock("@/modules/admin/publish", () => ({ changePublication: vi.fn() }));
vi.mock("@/modules/admin/product-delete", () => ({ deleteProductDraft: vi.fn() }));
import { updateCatalog } from "./actions";
it("successful dynamic tab save invalidates product layout including old and new descendant URLs; failed save does not", async () => {
  const payload = {
    detailMode: "dynamic",
    dynamicTabs: [
      { slug: "overview", label: "概述" },
      { slug: "camera-two", label: "概述" },
    ],
  };
  mocks.save.mockResolvedValueOnce({ ok: false, error: "duplicate" });
  await updateCatalog(207, "version", payload, []);
  expect(mocks.revalidate).not.toHaveBeenCalled();
  expect(mocks.expire).not.toHaveBeenCalled();
  mocks.save.mockResolvedValueOnce({ ok: true, data: "new-version" });
  await updateCatalog(207, "version", payload, []);
  expect(mocks.save).toHaveBeenLastCalledWith(207, "version", payload, []);
  expect(mocks.revalidate).toHaveBeenCalledWith("/[locale]/products/[id]", "layout");
  expect(mocks.expire).toHaveBeenCalledWith(["product:207", "hot-names"]);
});
