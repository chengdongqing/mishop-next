import { expect, it, vi } from "vite-plus/test";
import { GET } from "./route";
vi.mock("@/modules/storefront/appearance", () => ({
  readStorefrontAppearance: async () => ({ mode: "off", startsAt: null, endsAt: null }),
}));
it("returns only appearance data and server time, without engine configuration", async () => {
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    appearance: { mode: "off", startsAt: null, endsAt: null },
    serverNow: expect.any(Number),
  });
});
