import { expect, it } from "vite-plus/test";
import fixture from "@/docs/examples/pod-campaign-text.json";
import {
  nativeSourceDigest,
  projectNativePreview,
  freezeSimpleNativePreview,
  verifySimpleNativePreview,
} from "./native-preview-projection";
function rawDesign(id: number) {
  const artwork = structuredClone(fixture.products[0].printAreas[0].artwork);
  const template = artwork.document.templates[0];
  template.layers = template.layers.filter((layer) => ["color", "text"].includes(layer.type));
  return {
    id,
    payload: {
      id,
      name: artwork.name,
      width: artwork.width,
      high: artwork.height,
      templates: [template],
    },
  };
}
it("projects several direct database designs onto one host product without persisting a duplicate campaign", () => {
  const product = { id: 77, name: "商城测试商品" };
  const designs = [rawDesign(10), rawDesign(11)];
  const result = projectNativePreview(product, designs);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.projection.designs.map((d) => d.artworkId)).toEqual([10, 11]);
  expect(result.projection.purchasable).toBe(false);
  expect(result.projection.podProductId).toBe(product.id);
  expect(result.digest).toBe(nativeSourceDigest(product, designs));
  expect(nativeSourceDigest(product, [designs[1], designs[0]])).not.toBe(result.digest);
  expect(
    nativeSourceDigest(product, [
      { ...designs[0], payload: { ...designs[0].payload, name: "changed" } },
      designs[1],
    ]),
  ).not.toBe(result.digest);
});
it("fails closed for complex condition or missing design instead of misleading partial preview", () => {
  const design = rawDesign(10);
  const layers = design.payload.templates[0].layers;
  Object.assign(layers[0].property, {
    condition: { type: 1, layer: { value: 2, valueTargetIds: [3] } },
  });
  expect(projectNativePreview({ id: 77, name: "商城测试商品" }, [design]).ok).toBe(false);
  expect(projectNativePreview({ id: 77, name: "商城测试商品" }, []).ok).toBe(false);
});

it("freezes pure simple publication, keeps old projection unchanged and rejects changed content or injected image", () => {
  const product = { id: 77, name: "Frozen" };
  const result = projectNativePreview(product, [rawDesign(10)]);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const frozen = freezeSimpleNativePreview(product, result.projection);
  expect(verifySimpleNativePreview(frozen, 77)).toEqual(result.projection);
  expect(verifySimpleNativePreview(frozen, 78)).toBeNull();
  const tampered = structuredClone(frozen);
  tampered.projection.title = "Changed";
  expect(verifySimpleNativePreview(tampered, 77)).toBeNull();
  const image = structuredClone(result.projection);
  Object.assign(image.designs[0].layers[0], { kind: "image", imageUrl: "/private" });
  expect(() => freezeSimpleNativePreview(product, image)).toThrow();
});
