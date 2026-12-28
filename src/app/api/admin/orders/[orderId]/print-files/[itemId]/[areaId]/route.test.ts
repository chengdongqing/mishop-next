import { expect, it, vi } from "vite-plus/test";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), file: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: mocks.actor }));
vi.mock("@/modules/customization/order-print-downloads", () => ({
  readOrderPrintFile: mocks.file,
}));

it("serves production bytes only through the authorized order, item and print area lookup", async () => {
  const request = new Request("https://shop.example.invalid");
  const route = (itemId = "12") =>
    GET(request, { params: Promise.resolve({ orderId: "8", itemId, areaId: "3" }) });
  mocks.actor.mockResolvedValueOnce(null);
  expect((await route()).status).toBe(404);
  expect(mocks.file).not.toHaveBeenCalled();

  mocks.actor.mockResolvedValue(5);
  expect((await route("12x")).status).toBe(404);
  expect(mocks.file).not.toHaveBeenCalled();
  mocks.file.mockResolvedValueOnce(null);
  expect((await route()).status).toBe(404);
  expect(mocks.file).toHaveBeenLastCalledWith(5, 8, 12, 3, request.headers);

  const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  mocks.file.mockResolvedValueOnce({ bytes: Buffer.from(png), testOnly: false });
  const response = await route();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Content-Type")).toBe("image/png");
  expect(response.headers.get("Content-Disposition")).toContain("order-8-item-12-area-3.png");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
  mocks.file.mockResolvedValueOnce({
    bytes: Buffer.from(png),
    testOnly: true,
    qualityReview: true,
  });
  expect((await route()).headers.get("Content-Disposition")).toContain(
    "TEST-REVIEW-order-8-item-12-area-3.png",
  );
});
