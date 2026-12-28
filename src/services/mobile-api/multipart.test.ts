import { describe, expect, it } from "vite-plus/test";
import { boundedMultipart, imageFile } from "./multipart";

const path = "https://shop.example.test/api/v1/me/avatar";
describe("mobile image transport", () => {
  it("parses bounded multipart and rejects nonimages", async () => {
    const data = new FormData();
    data.append("file", new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" }));
    data.append("wrong", new File(["script"], "x.svg", { type: "image/svg+xml" }));
    const req = new Request(path, { method: "POST", body: data });
    const parsed = await boundedMultipart(req, 4096);
    expect(imageFile(parsed.get("file")).size).toBe(3);
    expect(() => imageFile(parsed.get("wrong"))).toThrow();
    expect(() => imageFile(null)).toThrow();
  });
  it("bounds the actual streamed body with no content-length", async () => {
    const data = new FormData();
    data.append("file", new File([new Uint8Array(256)], "photo.png", { type: "image/png" }));
    const req = new Request(path, { method: "POST", body: data });
    expect(req.headers.has("content-length")).toBe(false);
    await expect(boundedMultipart(req, 128)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects malformed or non-multipart bodies", async () => {
    await expect(
      boundedMultipart(new Request(path, { method: "POST", body: "none" }), 4096),
    ).rejects.toMatchObject({ status: 415 });
    await expect(
      boundedMultipart(
        new Request(path, {
          method: "POST",
          headers: { "Content-Type": "multipart/form-data; boundary=x" },
          body: "broken",
        }),
        4096,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
});
