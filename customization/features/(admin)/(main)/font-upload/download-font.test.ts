import { expect, it, vi } from "vite-plus/test";
import { downloadFontFile, fontDownloadFilename } from "./download-font";
import { downloadBlobFile } from "@pod/utils/file";

vi.mock("@pod/utils/file", () => ({ downloadBlobFile: vi.fn() }));

const woff2 = new Blob(["wOF2"], { type: "font/woff2" });

it("uses the actual imported WOFF2 format for names without an extension", async () => {
  expect(await fontDownloadFilename("GochiHand-Regular", woff2)).toBe("GochiHand-Regular.woff2");
});

it("retains a correct suffix and replaces an incorrect font suffix", async () => {
  expect(await fontDownloadFilename("GochiHand-Regular.WOFF2", woff2)).toBe(
    "GochiHand-Regular.WOFF2",
  );
  expect(await fontDownloadFilename("GochiHand-Regular.ttf", woff2)).toBe(
    "GochiHand-Regular.woff2",
  );
});

it("supports WOFF, TTF, OTF and signature-verified binary MIME", async () => {
  for (const [signature, type, result] of [
    ["wOFF", "font/woff", "woff"],
    ["\x00\x01\x00\x00", "font/ttf", "ttf"],
    ["OTTO", "font/otf", "otf"],
    ["wOF2", "application/octet-stream", "woff2"],
  ]) {
    expect(await fontDownloadFilename("Example", new Blob([signature], { type }))).toBe(
      "Example." + result,
    );
  }
});

it("sanitizes filename fragments and rejects mislabeled or nonfont content", async () => {
  expect(await fontDownloadFilename("../x/y:*", woff2)).toBe("_x_y__.woff2");
  await expect(
    fontDownloadFilename("Example", new Blob(["html"], { type: "font/woff2" })),
  ).rejects.toThrow();
  await expect(
    fontDownloadFilename("Example", new Blob(["OTTO"], { type: "font/woff2" })),
  ).rejects.toThrow();
});

it("downloads the local hash URL once with the corrected filename; rejects other sources", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(woff2));
  vi.stubGlobal("fetch", fetcher);
  try {
    const source =
      "/api/customization/media/4126c4a53e82a346d6578131fe0937fb4c701da27d9c37caef79e75a32ca2408";
    await downloadFontFile("GochiHand-Regular", source);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(source, { redirect: "error" });
    expect(downloadBlobFile).toHaveBeenCalledWith("GochiHand-Regular.woff2", expect.any(Blob));
    await expect(
      downloadFontFile("GochiHand-Regular", "https://example.test/file"),
    ).rejects.toThrow();
    await expect(downloadFontFile("GochiHand-Regular", source + "?x=1")).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("never downloads an error response", async () => {
  vi.mocked(downloadBlobFile).mockClear();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not found", { status: 404 })));
  try {
    await expect(downloadFontFile("Example", "/api/customization/media/abc")).rejects.toThrow();
    expect(downloadBlobFile).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
