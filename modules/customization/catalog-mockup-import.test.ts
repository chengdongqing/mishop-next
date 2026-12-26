import { expect, it, vi } from "vite-plus/test";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("@pod/server/auth", () => ({ customizationPermission: vi.fn() }));
vi.mock("@pod/server/api/media-operations", () => ({ uploadMedia: vi.fn() }));
import { allowedCatalogCdn, publicIpv4 } from "./catalog-mockup-import";
it("only accepts exact HTTPS configured catalog origin without credentials or redirects", () => {
  expect(allowedCatalogCdn("https://cdn.cnbj1.fds.api.mi-img.com/demo.png")).not.toBeNull();
  expect(
    allowedCatalogCdn("https://cdn.cnbj0.fds.api.mi-img.com/b2c-shopapi-pms/demo.jpg"),
  ).not.toBeNull();
  for (const u of [
    "http://cdn.cnbj1.fds.api.mi-img.com/img",
    "https://cdn.cnbj1.fds.api.mi-img.com.evil.test/x",
    "https://x@cdn.cnbj1.fds.api.mi-img.com/x",
    "https://127.0.0.1/x",
    "https://cdn.cnbj1.fds.api.mi-img.com:81/x",
  ])
    expect(allowedCatalogCdn(u)).toBeNull();
});
it("rejects private and reserved IPv4 resolution", () => {
  expect(publicIpv4("8.8.8.8")).toBe(true);
  for (const a of [
    "127.0.0.1",
    "169.254.169.254",
    "10.1.2.3",
    "100.64.0.1",
    "192.168.1.1",
    "172.16.1.1",
    "0.0.0.0",
    "198.18.1.1",
    "203.0.113.1",
    "::1",
  ])
    expect(publicIpv4(a)).toBe(false);
});
