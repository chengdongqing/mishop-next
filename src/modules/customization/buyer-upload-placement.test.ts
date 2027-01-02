import { expect, it, vi } from "vite-plus/test";
import { isNativeBuyerUploadLayer } from "@pod/contracts/api/native-buyer-upload";
import { resolveBuyerUploadDescriptors } from "./buyer-upload-repository";
import type { RichNativePreviewSnapshot } from "./native-preview-rich";

const execute = vi.hoisted(() => vi.fn());
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({ $client: { execute } }) }));

const layer = {
  layer_id: 7,
  type: "image",
  property: { individuation_image: { option: 3 }, imageUpload: { type: 3 } },
  tools: { left: 0, top: 0, width: 100, height: 100, angle: 0 },
};
const artifact = {
  product: { id: 1 },
  digest: "a".repeat(64),
  designs: [{ id: 2, document: { templates: [{ tid: 3, layers: [layer] }] } }],
} as unknown as RichNativePreviewSnapshot;
const descriptor = {
  productId: 1,
  artworkId: 2,
  templateId: 3,
  layerId: 7,
  skuId: 4,
  designRevision: artifact.digest,
  uploadId: "b".repeat(32),
  originalSha256: "c".repeat(64),
  printSha256: "d".repeat(64),
  width: 600,
  height: 400,
};
const placement = { left: -14.5, top: 10, width: 180, height: 120, angle: 22.5 };
function resolve(owner: number | undefined, rect = placement) {
  return resolveBuyerUploadDescriptors(owner, artifact, 4, {
    version: 1,
    campaignId: 1,
    podProductId: 1,
    designRevision: artifact.digest,
    designs: [
      {
        artworkId: 2,
        templateId: 3,
        answers: [
          {
            layerId: 7,
            layerType: "image",
            value: { uploadId: descriptor.uploadId, placement: rect },
          },
        ],
      },
    ],
  });
}
it("binds the placement to the owned, scoped upload and its oriented pixel ratio", async () => {
  await expect(resolve(undefined)).rejects.toThrow();
  expect(execute).not.toHaveBeenCalled();
  execute.mockResolvedValueOnce([[]]);
  await expect(resolve(12)).rejects.toThrow();
  expect(execute).toHaveBeenCalledWith(expect.stringContaining("u.user_id=?"), [
    descriptor.uploadId,
    12,
  ]);
  for (const change of [
    { skuId: 99 },
    { designRevision: "b".repeat(64) },
    { layerId: 99 },
    { templateId: 99 },
    { artworkId: 99 },
    { productId: 99 },
  ]) {
    execute.mockResolvedValueOnce([[{ ...descriptor, ...change }]]);
    await expect(resolve(12)).rejects.toThrow("scope");
  }
  execute.mockResolvedValue([[descriptor]]);
  await expect(resolve(12, { ...placement, height: 122 })).rejects.toThrow("aspect");
  await expect(resolve(12)).resolves.toEqual([descriptor]);
});
it("keeps unsupported processing out of the reposition path", () => {
  for (const extra of [
    { type: 4 },
    { useCutOut: true },
    { customShape: { enabled: true } },
    { imageEffectSet: { imageEffects: ["x"] } },
    { imageEffectSet: { imageEffectList: [{}] } },
  ]) {
    expect(
      isNativeBuyerUploadLayer({
        ...layer,
        property: { ...layer.property, imageUpload: { type: 3, ...extra } },
      }),
    ).toBe(false);
  }
});
