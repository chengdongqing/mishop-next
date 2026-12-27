import { afterEach, expect, it, vi } from "vite-plus/test";
import { adoptCatalogMockup } from "./catalog-mockup-asset";
const mocks = vi.hoisted(() => ({ authorization: vi.fn(), upload: vi.fn() }));
vi.mock("@/services/customization-bindings", () => ({
  importCustomizationCatalogMockup: mocks.authorization,
}));
vi.mock("./mockup-upload", () => ({ uploadMockupAsset: mocks.upload }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const source =
  "https://cdn.cnbj0.fds.api.mi-img.com/b2c-shopapi-pms/75430C54AC5944E773D050D1B69DBAB3.jpg";
it("downloads CORS bytes without credentials or redirects only after authorized server network failure", async () => {
  mocks.authorization.mockResolvedValue({ ok: false, browserFallback: true });
  mocks.upload.mockResolvedValue({
    imageUrl: "/api/customization/media/local",
    width: 10,
    height: 10,
  });
  const fetchMock = vi.fn(
    async () =>
      new Response(new Uint8Array([255, 216, 255]), { headers: { "Content-Type": "image/jpeg" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  expect(await adoptCatalogMockup(206, source)).toMatchObject({
    imageUrl: "/api/customization/media/local",
  });
  expect(mocks.authorization).toHaveBeenCalledWith(206, source);
  expect(fetchMock).toHaveBeenCalledWith(
    source,
    expect.objectContaining({ mode: "cors", credentials: "omit", redirect: "error" }),
  );
  expect(mocks.upload.mock.calls[0][0]).toMatchObject({ type: "image/jpeg", size: 3 });
});
it("never bypasses authorization failures, unapproved image origin, or oversized bytes", async () => {
  const fetchMock = vi.fn(
    async () =>
      new Response(new Uint8Array([1]), {
        headers: { "Content-Type": "image/jpeg", "Content-Length": String(9 * 1024 * 1024) },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  mocks.authorization.mockResolvedValue({ ok: false, browserFallback: false });
  await expect(adoptCatalogMockup(206, source)).rejects.toThrow("source");
  expect(fetchMock).not.toHaveBeenCalled();
  mocks.authorization.mockResolvedValue({ ok: false, browserFallback: true });
  await expect(adoptCatalogMockup(206, "https://example.invalid/img.jpg")).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  await expect(adoptCatalogMockup(206, source)).rejects.toThrow("network");
  expect(mocks.upload).not.toHaveBeenCalled();
});
