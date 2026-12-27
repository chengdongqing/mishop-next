import { readFileSync } from "node:fs";
import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import { canonicalRuntimeJson } from "./runtime-artifact";
import { verifyNativeHandoff } from "./runtime-handoff";
const artifact = JSON.parse(
  readFileSync(
    new URL("../../../docs/examples/pod-runtime-rich-fixture.json", import.meta.url),
    "utf8",
  ),
);
const binding = {
  campaignId: artifact.campaignId,
  podProductId: artifact.podProductId,
  designRevision: artifact.designRevision,
  hostProductId: 100,
  hostSkuId: 101,
};
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const trust = {
  publicKeyPem: publicKey.export({ format: "pem", type: "spki" }) as string,
  issuer: "pod-test",
  audience: "mi-test",
  now: 1001,
};
const payload = {
  kind: "shoppaas.pod.selection-handoff",
  version: 1,
  issuer: "pod-test",
  audience: "mi-test",
  issuedAt: 1000,
  expiresAt: 1600,
  selection: {
    version: 1,
    campaignId: binding.campaignId,
    podProductId: binding.podProductId,
    designRevision: binding.designRevision,
    designs: [
      {
        artworkId: 910003,
        templateId: 1,
        answers: [
          { layerId: 2, layerType: "option", value: { id: 101 } },
          { layerId: 3, layerType: "image", value: { id: 203 } },
          { layerId: 4, layerType: "text", value: { text: "Dog" } },
        ],
      },
    ],
  },
  validation: {
    ok: true,
    previewOnly: true,
    designs: [
      {
        artworkId: 910003,
        templateId: 1,
        activeFormLayerIds: [2, 3, 4],
        visibleCanvasLayerIds: [1, 3, 4],
      },
    ],
  },
  fulfillment: { status: "unverified", requiredProof: "native-print-v1" },
};
const envelope = (p: unknown) => ({
  payload: p,
  signature: sign(null, Buffer.from(canonicalRuntimeJson(p)), privateKey).toString("base64url"),
});
describe("native preview selection handoff", () => {
  it("verifies trusted short-lived result, derives stable preview snapshot and never allows checkout", () => {
    const result = verifyNativeHandoff(envelope(payload), artifact, binding, trust);
    expect(result.checkoutAllowed).toBe(false);
    expect(result.previewOnly).toBe(true);
    expect(result.snapshot.production?.status).toBe("unverified");
    expect(result.lineKey).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyNativeHandoff(envelope(payload), artifact, binding, trust).lineKey).toBe(
      result.lineKey,
    );
    const changed = structuredClone(payload);
    changed.selection.designs[0].answers[2].value = { text: "Cat" };
    expect(verifyNativeHandoff(envelope(changed), artifact, binding, trust).lineKey).not.toBe(
      result.lineKey,
    );
  });
  it("rejects tampering, wrong issuer, wrong SKU, expiry or invented proof", () => {
    const signed = envelope(payload);
    expect(() =>
      verifyNativeHandoff(
        { ...signed, payload: { ...payload, price: 1 } },
        artifact,
        binding,
        trust,
      ),
    ).toThrow();
    expect(() => verifyNativeHandoff(signed, artifact, binding, { ...trust, now: 1600 })).toThrow();
    expect(() =>
      verifyNativeHandoff(signed, artifact, binding, { ...trust, audience: "other" }),
    ).toThrow();
    expect(() =>
      verifyNativeHandoff(signed, artifact, { ...binding, podSkuId: 3 }, trust),
    ).toThrow();
    expect(() =>
      verifyNativeHandoff(
        envelope({ ...payload, fulfillment: { status: "verified" } }),
        artifact,
        binding,
        trust,
      ),
    ).toThrow();
  });
});
