import { beforeEach, expect, it, vi } from "vite-plus/test";
import { publicData, expirePublicTags, PUBLIC_TAGS } from "./public-cache";

const mock = vi.hoisted(() => ({ cache: vi.fn(), tag: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: mock.cache, updateTag: mock.tag }));
vi.mock("@/infrastructure/config", () => ({ databaseUrl: () => "mysql://fixture" }));
beforeEach(() => vi.clearAllMocks());

it("never sets a time-based expiry for public data", async () => {
  vi.stubEnv("NODE_ENV", "production");
  try {
    mock.cache.mockImplementation((read) => read);
    expect(await publicData(["videos"], [PUBLIC_TAGS.videos], async () => [1])).toEqual([1]);
    expect(mock.cache).toHaveBeenCalledWith(expect.any(Function), expect.any(Array), {
      tags: [PUBLIC_TAGS.videos],
      revalidate: false,
    });
  } finally {
    vi.unstubAllEnvs();
  }
});

it("deduplicates event invalidations and never silently hides their failure", () => {
  expirePublicTags([PUBLIC_TAGS.videos, PUBLIC_TAGS.videos, PUBLIC_TAGS.header]);
  expect(mock.tag.mock.calls).toEqual([[PUBLIC_TAGS.videos], [PUBLIC_TAGS.header]]);
  mock.tag.mockImplementationOnce(() => {
    throw Error("unavailable");
  });
  expect(() => expirePublicTags([PUBLIC_TAGS.videos])).toThrow("unavailable");
});
