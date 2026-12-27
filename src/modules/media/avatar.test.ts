import { expect, it, vi } from "vite-plus/test";
import { mkdtemp, readdir, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { normalizeAvatar, resolveAvatarReference } from "./avatar";
import { uploadAvatar } from "@/services/avatar-upload";
import { GET } from "@/app/files/[filename]/route";

const session = vi.hoisted(() => ({ user: null as number | null }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => session.user }));

const file = (data: Buffer, type: string, name = "avatar.png") =>
  new File([new Uint8Array(data)], name, { type });
const raster = (width = 20, height = 20) =>
  sharp({ create: { width, height, channels: 3, background: "orange" } })
    .png()
    .toBuffer();

it("only authenticated users may upload; actual re-encoded bytes use a fixed owned WebP path", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "mishop-avatar-test-"));
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(dir);
  try {
    const source = await raster(700, 550);
    session.user = null;
    expect(await uploadAvatar(file(source, "image/png"))).toEqual({
      ok: false,
      error: "avatar_auth_required",
    });
    await expect(readdir(path.join(dir, "public"))).rejects.toThrow();
    session.user = 13;
    const result = await uploadAvatar(file(source, "image/png", "../../malicious.html"));
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error("expected successful upload");
    expect(result.data).toMatch(/^\/files\/avatar-13-[a-f0-9]{32}\.webp$/);
    const filename = result.data.split("/").at(-1)!;
    const stored = await readFile(path.join(dir, "public/uploads", filename));
    const metadata = await sharp(stored).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 512 });
    expect(metadata.height).toBeLessThanOrEqual(512);
    expect(stored).not.toEqual(source);
    const response = await GET(new Request("http://localhost" + result.data), {
      params: Promise.resolve({ filename }),
    });
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(stored);
    expect(await resolveAvatarReference(13, "/avatar.webp", result.data)).toEqual({
      ok: true,
      value: result.data,
    });
    expect(await resolveAvatarReference(14, null, result.data)).toEqual({ ok: false });
    const fake = `/files/avatar-13-${"0".repeat(32)}.webp`;
    expect(await resolveAvatarReference(13, null, fake)).toEqual({ ok: false });
    await symlink(
      path.join(dir, "public/uploads", filename),
      path.join(dir, "public/uploads", fake.split("/").at(-1)!),
    );
    expect(await resolveAvatarReference(13, null, fake)).toEqual({ ok: false });
  } finally {
    session.user = null;
    cwd.mockRestore();
    await rm(dir, { recursive: true, force: true });
  }
});

it("rejects fake scripts, mislabeled raster data, unsupported SVG, oversize and over-wide pixels", async () => {
  const png = await raster();
  for (const input of [
    file(Buffer.from("<script>alert(1)</script>"), "image/png"),
    file(png, "image/jpeg"),
    file(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
      "image/svg+xml",
    ),
    file(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png"),
    file(await raster(4097, 2), "image/png"),
    file(png.subarray(0, 20), "image/png"),
  ])
    await expect(normalizeAvatar(input)).rejects.toThrow("avatar_invalid_image");
});

it("preserves unchanged legacy/OAuth/default avatars but disallows external changes, arbitrary paths and other-owner names", async () => {
  const old = "https://oauth-avatar.example.invalid/existing.png";
  expect(await resolveAvatarReference(13, old, old)).toEqual({ ok: true, value: old });
  expect(await resolveAvatarReference(13, "/files/legacy.png", "/files/legacy.png")).toEqual({
    ok: true,
    value: "/files/legacy.png",
  });
  expect(await resolveAvatarReference(13, null, "/avatar.webp")).toEqual({ ok: true, value: null });
  for (const candidate of [
    "../../../.env.local",
    "https://other.example.invalid/a.png",
    "/avatar.webp",
    "/files/avatar-14-" + "a".repeat(32) + ".webp",
    "/files/avatar-13-" + "a".repeat(32) + ".webp?x=1",
    null,
  ]) {
    expect(await resolveAvatarReference(13, old, candidate)).toEqual({ ok: false });
  }
});
