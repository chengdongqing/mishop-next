import { it, vi, expect, beforeEach } from "vite-plus/test";
import { updateArtworkEngine } from "./actions";
const mocks = vi.hoisted(() => ({
  grant: vi.fn(),
  save: vi.fn(),
  expire: vi.fn(),
  publish: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/modules/admin/catalog", () => ({ requireAdminPermission: mocks.grant }));
vi.mock("@/modules/storefront/appearance", () => ({
  saveArtworkEngine: mocks.save,
  APPEARANCE_TAG: "shop:appearance",
}));
vi.mock("@/modules/storefront/seo", () => ({}));
vi.mock("@/modules/storefront/public-cache", () => ({ expirePublicTags: mocks.expire }));
vi.mock("@/infrastructure/realtime", () => ({ publishRealtime: mocks.publish }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.grant.mockResolvedValue(42);
  mocks.save.mockResolvedValue(true);
});
it.each(["canvas", "svg"])(
  "saves the global %s engine and refreshes all clients",
  async (engine) => {
    expect(await updateArtworkEngine(engine)).toEqual({ ok: true, data: engine });
    expect(mocks.grant).toHaveBeenCalledWith("canManageAppearance", "/admin/system/settings");
    expect(mocks.save).toHaveBeenCalledWith(engine, 42);
    expect(mocks.expire).toHaveBeenCalledWith(["shop:appearance"]);
    expect(mocks.publish).toHaveBeenCalledWith({ topic: "storefront" });
  },
);
it("rejects unknown engines and does not broadcast failed writes", async () => {
  expect((await updateArtworkEngine("unsupported")).ok).toBe(false);
  expect(mocks.save).not.toHaveBeenCalled();
  mocks.save.mockResolvedValue(false);
  expect((await updateArtworkEngine("canvas")).ok).toBe(false);
  expect(mocks.expire).not.toHaveBeenCalled();
  expect(mocks.publish).not.toHaveBeenCalled();
});
