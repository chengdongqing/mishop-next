import { beforeEach, expect, it, vi } from "vite-plus/test";
import { customizationPermission, validOrigin } from "./auth";
const { session, limit, select } = vi.hoisted(() => ({
  session: vi.fn(),
  limit: vi.fn(),
  select: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: session }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ select }),
}));
beforeEach(() => {
  session.mockReset();
  limit.mockReset();
  select.mockReset();
  select.mockReturnValue({ from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }) });
});
it("anonymous request does not query database", async () => {
  session.mockResolvedValue(null);
  expect(await customizationPermission()).toBe("anonymous");
  expect(select).not.toHaveBeenCalled();
});
it("active host catalog permission controls exact read / write boundary", async () => {
  session.mockResolvedValue(5);
  for (const [row, expected] of [
    [undefined, "forbidden"],
    [{ enabled: false, reader: true, editor: true }, "forbidden"],
    [{ enabled: true, reader: false, editor: true }, "forbidden"],
    [{ enabled: true, reader: true, editor: false }, "reader"],
    [{ enabled: true, reader: true, editor: true }, "editor"],
  ] as const) {
    limit.mockResolvedValue(row ? [row] : []);
    expect(await customizationPermission()).toBe(expected);
  }
});
it("rejects cross-origin writes and cross-site fetch metadata", () => {
  const url = "https://shop.example/api/customization/v1/artworks";
  expect(validOrigin(new Request(url, { headers: { origin: "https://shop.example" } }))).toBe(true);
  expect(validOrigin(new Request(url, { headers: { origin: "https://other.example" } }))).toBe(
    false,
  );
  expect(validOrigin(new Request(url, { headers: { "sec-fetch-site": "cross-site" } }))).toBe(
    false,
  );
});
