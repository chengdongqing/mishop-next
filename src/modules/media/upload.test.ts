import { expect, it, vi } from "vite-plus/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { POST } from "@/app/api/admin/media/route";
import { GET } from "@/app/files/[filename]/route";
import { getDatabase } from "@/infrastructure/database";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 1 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("真实媒体上传、格式校验、权限、文件响应和 byte-range", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "mishop-media-test-"));
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(dir);
  const grant = { product: true, content: true };
  vi.mocked(getDatabase).mockReturnValue({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [grant] }) }) }),
  } as unknown as ReturnType<typeof getDatabase>);
  const link = "http://localhost/api/admin/media?scope=product&kind=image";
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XwF0AAAAASUVORK5CYII=",
    "base64",
  );
  function request(origin = "http://localhost", body: Buffer = png) {
    return new Request(link, {
      method: "POST",
      headers: { origin: origin, "content-type": "image/png" },
      body: new Uint8Array(body),
    });
  }
  try {
    expect((await POST(request("http://other.test"))).status).toBe(403);
    grant.product = false;
    expect((await POST(request())).status).toBe(403);
    grant.product = true;
    expect((await POST(request("http://localhost", Buffer.from("not a PNG file!")))).status).toBe(
      400,
    );
    const response = await POST(request());
    expect(response.status).toBe(200);
    const { url, size } = await response.json();
    expect(size).toBe(png.length);
    const params = Promise.resolve({ filename: url.split("/").at(-1) });
    const file = await GET(new Request("http://localhost" + url), { params });
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await file.arrayBuffer())).toEqual(png);
    const partial = await GET(
      new Request("http://localhost" + url, { headers: { range: "bytes=0-7" } }),
      { params },
    );
    expect(partial.status).toBe(206);
    expect(Buffer.from(await partial.arrayBuffer())).toEqual(png.subarray(0, 8));
  } finally {
    cwd.mockRestore();
    await rm(dir, { force: true, recursive: true });
  }
});
