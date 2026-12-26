import { expect, it, vi } from "vite-plus/test";
import sharp from "sharp";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { getDatabase } from "@/infrastructure/database";
import {
  normalizeReviewPhoto,
  readReviewPhoto,
  reviewPhotoFiles,
  storeReviewPhotos,
  discardReviewPhotos,
} from "./photo-media";
import { GET } from "@/app/api/reviews/photos/[id]/route";

const mock = vi.hoisted(() => ({ viewer: undefined as number | undefined, execute: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => mock.viewer }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("validates photo limits, rejects forged URLs and files, and emits actual resized WebP", async () => {
  const png = await sharp({ create: { width: 1900, height: 1000, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const file = new File([new Uint8Array(png)], "image.png", { type: "image/png" });
  const form = new FormData();
  form.append("photo", file);
  expect(reviewPhotoFiles(form)).toHaveLength(1);
  const photo = await normalizeReviewPhoto(file);
  expect(await sharp(photo.bytes).metadata()).toMatchObject({
    format: "webp",
    width: 1600,
    height: 842,
  });
  await expect(
    normalizeReviewPhoto(new File(["<script>bad</script>"], "fake.png", { type: "image/png" })),
  ).rejects.toThrow("review_photo_invalid");
  form.append("photo", "https://example.invalid/fake");
  expect(() => reviewPhotoFiles(form)).toThrow();
  const oversized = new FormData();
  for (let i = 0; i < 11; i++) oversized.append("photo", file);
  expect(() => reviewPhotoFiles(oversized)).toThrow("review_photo_limit");
});

it("stores real bytes in the file server, uses only the saved review URL for authorized access", async () => {
  const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "blue" } })
    .png()
    .toBuffer();
  const photo = await normalizeReviewPhoto(
    new File([new Uint8Array(png)], "image.png", { type: "image/png" }),
  );
  vi.mocked(getDatabase).mockReturnValue({
    $client: { execute: mock.execute },
  } as unknown as ReturnType<typeof getDatabase>);
  const root = await mkdtemp(path.join(tmpdir(), "mishop-review-photos-"));
  vi.stubEnv("MISHOP_MEDIA_ROOT", root);
  try {
    const stored = await storeReviewPhotos(17, [photo]);
    const url = stored.urls[0],
      id = url.split("/").at(-1)!;
    const filename = path.join(root, "review-photos", stored.keys[0] + ".webp");
    expect(await readFile(filename)).toEqual(photo.bytes);
    mock.execute.mockResolvedValueOnce([[{ urls: JSON.stringify([url]) }]]);
    const response = await GET(new Request("http://localhost" + url), {
      params: Promise.resolve({ id }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(photo.bytes);
    expect(mock.execute).toHaveBeenLastCalledWith(
      expect.stringContaining("r.visible=1 AND p.enabled=1"),
      [0, 17, 0],
    );
    expect(mock.execute.mock.lastCall?.[0]).toContain("r.user_id=? OR a.can_manage_reviews=1");
    mock.execute.mockResolvedValueOnce([[]]);
    expect(await readReviewPhoto(id, 9)).toBeNull();
    mock.execute.mockResolvedValueOnce([[{ urls: ["/different/photo"] }]]);
    expect(await readReviewPhoto(id, 9)).toBeNull();
    await writeFile(filename, Buffer.from("tampered"));
    mock.execute.mockResolvedValueOnce([[{ urls: [url] }]]);
    expect(await readReviewPhoto(id, 9)).toBeNull();
    expect(await readReviewPhoto("https://example.invalid/photo", 9)).toBeNull();
    await discardReviewPhotos(stored.keys);
    await expect(readFile(filename)).rejects.toThrow();
  } finally {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});
