import { expect, it, vi } from "vite-plus/test";
import { GET } from "./route";
vi.mock("@/modules/storefront/appearance", () => ({
  readArtworkEngine: async () => "svg",
  readStorefrontAppearance: async () => ({ mode: "off", startsAt: null, endsAt: null }),
}));
it("returns appearance, global engine and server time", async () => {
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    artworkEngine: "svg",
    appearance: { mode: "off", startsAt: null, endsAt: null },
    serverNow: expect.any(Number),
  });
});
