// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { downloadImage } from "./utils";
import { mediaLimit } from "@/modules/media/media-types";

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
const fetchMock = vi.fn();
const save = vi.fn();
const createUrl = vi.fn(() => "blob:download");
const revokeUrl = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: createUrl,
      revokeObjectURL: revokeUrl,
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    save(this.download, this.href);
  });
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("downloads same-origin raster bytes directly with the actual file suffix", async () => {
  fetchMock.mockResolvedValue(new Response(png, { headers: { "content-type": "image/png" } }));
  await downloadImage("/files/review.jpg");
  expect(fetchMock).toHaveBeenCalledWith(
    new URL("/files/review.jpg", location.href).href,
    expect.objectContaining({ credentials: "same-origin", redirect: "error", mode: "cors" }),
  );
  expect(save).toHaveBeenCalledWith("review.png", "blob:download");
  expect(revokeUrl).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(revokeUrl).toHaveBeenCalledWith("blob:download");
});

it("does not send credentials or referrer to an external image", async () => {
  fetchMock.mockResolvedValue(new Response(png, { headers: { "content-type": "image/png" } }));
  await downloadImage("https://images.example.test/review.png");
  expect(fetchMock).toHaveBeenCalledWith(
    "https://images.example.test/review.png",
    expect.objectContaining({
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    }),
  );
});

it("rejects non-HTTP URLs and embedded credentials without fetching", async () => {
  for (const url of [
    "file:///tmp/a",
    "javascript:alert(1)",
    "https://name:secret@example.test/img",
  ])
    await expect(downloadImage(url)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("does not download HTML or bytes masquerading as images", async () => {
  fetchMock
    .mockResolvedValueOnce(new Response("<html>", { headers: { "content-type": "text/html" } }))
    .mockResolvedValueOnce(new Response("<html>", { headers: { "content-type": "image/png" } }));
  await expect(downloadImage("/files/malformed")).rejects.toThrow();
  await expect(downloadImage("/files/fake.png")).rejects.toThrow();
  expect(createUrl).not.toHaveBeenCalled();
});

it("enforces the actual streamed size even if Content-Length is absent or dishonest", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(mediaLimit("image")));
      controller.enqueue(new Uint8Array([1]));
      controller.close();
    },
  });
  fetchMock.mockResolvedValue(
    new Response(body, {
      headers: { "content-type": "image/png", "content-length": "1" },
    }),
  );
  await expect(downloadImage("/files/oversize.png")).rejects.toThrow("Image too large");
  expect(createUrl).not.toHaveBeenCalled();
});

it("reports a CORS/network failure without using any server proxy", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(downloadImage("https://images.example.test/blocked.png")).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(createUrl).not.toHaveBeenCalled();
});
