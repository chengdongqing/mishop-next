import { beforeEach, expect, it, vi } from "vite-plus/test";
import { draftArtworkDetailsSchema } from "./product-binding-model";
import { loadPresentationArtworks } from "./product-presentation";

const payload = {
  name: "Cat Mom",
  width: 500,
  high: 400,
  preview_image: "/api/customization/media/demo",
  templates: [{ tid: 17, name: "Front" }],
};
it("validates arbitrary draft identifiers without accepting duplicate or commerce fields", () => {
  const input = { productId: 20, artworkIds: [7, 10] };
  expect(draftArtworkDetailsSchema.parse(input)).toEqual(input);
  for (const invalid of [
    { ...input, artworkIds: [7, 7] },
    { ...input, artworkIds: [0] },
    { ...input, productId: -1 },
    { ...input, price: 1 },
  ]) {
    expect(draftArtworkDetailsSchema.safeParse(invalid).success).toBe(false);
  }
});
it("reads actual design metadata by selected identifiers independently of stored association", async () => {
  const execute = vi.fn(async (_sql: string, _params: number[]) => [
    [
      { id: 10, payload },
      { id: 7, payload: { ...payload, name: "Other" } },
    ],
  ]);
  const db = { execute } as unknown as Parameters<typeof loadPresentationArtworks>[0];
  const details = await loadPresentationArtworks(db, [7, 10]);
  expect(details).toMatchObject([
    { id: 7, name: "Other" },
    { id: 10, width: 500, height: 400, templates: [{ id: 17, name: "Front" }] },
  ]);
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledWith(
    expect.stringContaining("collection='custom_template'"),
    [7, 10],
  );
  expect(execute.mock.calls[0][0]).not.toMatch(
    /INSERT|UPDATE|DELETE|product_customization_designs/,
  );
});

const mocks = vi.hoisted(() => ({ permission: vi.fn(), execute: vi.fn() }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ $client: { execute: mocks.execute } }),
}));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mocks.permission }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: () => 42 }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw Error("redirect");
  },
  forbidden: () => {
    throw Error("forbidden");
  },
  notFound: () => {
    throw Error("not found");
  },
}));
vi.mock("./published-customization", () => ({ readPublishedNativeRecord: vi.fn() }));
vi.mock("./native-preview-rich", () => ({ prepareRichNativePreview: vi.fn() }));
vi.mock("./native-preview-projection", () => ({
  nativeSourceDigest: vi.fn(),
  projectNativePreview: vi.fn(),
}));
vi.mock("./native-mockup-publication", () => ({ prepareNativeMockupPublication: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.permission.mockResolvedValue("editor");
  mocks.execute.mockImplementation(async (sql: string) =>
    sql.includes("SELECT id FROM products") ? [[{ id: 20 }]] : [[{ id: 7, payload }]],
  );
});
it("allows only the authorized editor to read real unsaved design details and never writes product links", async () => {
  const { readDraftArtworkDetails } = await import("./product-binding");
  expect(await readDraftArtworkDetails({ productId: 20, artworkIds: [7] })).toMatchObject([
    { id: 7, name: "Cat Mom" },
  ]);
  expect(mocks.execute.mock.calls.every(([sql]) => sql.startsWith("SELECT"))).toBe(true);
  mocks.execute.mockClear();
  mocks.permission.mockResolvedValue("viewer");
  await expect(readDraftArtworkDetails({ productId: 20, artworkIds: [7] })).rejects.toThrow();
  expect(mocks.execute).not.toHaveBeenCalled();
  mocks.permission.mockResolvedValue("editor");
  await expect(readDraftArtworkDetails({ productId: 20, artworkIds: [9] })).rejects.toThrow();
});
