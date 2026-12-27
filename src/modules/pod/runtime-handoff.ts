import { createHash, createPublicKey, verify } from "node:crypto";
import type { CustomizationSnapshot } from "../../types/customization";
import { customizationSnapshot, snapshotIdentity } from "../cart/customization";
import {
  canonicalRuntimeJson,
  parsePortableRuntimeArtifact,
  type RuntimeBindingIdentity,
} from "./runtime-artifact";

type Data = Record<string, unknown>;
const obj = (v: unknown): Data => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("定制交接格式无效");
  return v as Data;
};
function strict(v: Data, fields: string[]) {
  if (Object.keys(v).some((key) => !fields.includes(key))) throw Error("定制交接字段无效");
}
function positive(v: unknown): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v <= 0) throw Error("编号无效");
  return v;
}
export interface NativeHandoffBinding extends RuntimeBindingIdentity {
  hostProductId: number;
  hostSkuId: number;
}
export interface NativeHandoffPreview {
  previewOnly: true;
  checkoutAllowed: false;
  lineKey: string;
  snapshot: CustomizationSnapshot;
}
/** Future authorized fulfillment certificate must bind exact line identity,
 * renderer version and all approved print areas, raster dimensions/density
 * and byte digests. This is a protocol boundary, not authorization. */
export interface NativePrintProofV1 {
  kind: "shoppaas.pod.native-print";
  version: 1;
  designRevision: string;
  selectionDigest: string;
  rendererRevision: string;
  assetsDigest: string;
  areas: Array<{
    artworkId: number;
    templateId: number;
    printAreaId: number;
    sha256: string;
    mime: "image/png";
    bytes: number;
    widthPx: number;
    heightPx: number;
    dpi: number;
  }>;
}
/** Only a trusted POD server validates native conditions. Verify its short-lived
 * signed result against host-configured public key and owner-approved binding.
 * Deliberately returns preview only; never invoke ordinary cart writes. */
export function verifyNativeHandoff(
  raw: unknown,
  rawArtifact: unknown,
  binding: NativeHandoffBinding,
  trust: { publicKeyPem: string; issuer: string; audience: string; now: number },
): NativeHandoffPreview {
  const artifact = parsePortableRuntimeArtifact(rawArtifact, binding);
  positive(binding.hostProductId);
  positive(binding.hostSkuId);
  const json = canonicalRuntimeJson(raw);
  if (Buffer.byteLength(json) > 120_000) throw Error("定制交接超限");
  const envelope = obj(JSON.parse(json));
  strict(envelope, ["payload", "signature"]);
  const p = obj(envelope.payload);
  const sig = envelope.signature;
  const key = createPublicKey(trust.publicKeyPem);
  if (
    key.asymmetricKeyType !== "ed25519" ||
    typeof sig !== "string" ||
    !/^[A-Za-z0-9_-]{86}$/.test(sig) ||
    !verify(null, Buffer.from(canonicalRuntimeJson(p)), key, Buffer.from(sig, "base64url"))
  )
    throw Error("定制交接签名无效");
  strict(p, [
    "kind",
    "version",
    "issuer",
    "audience",
    "issuedAt",
    "expiresAt",
    "selection",
    "validation",
    "fulfillment",
  ]);
  if (
    p.kind !== "shoppaas.pod.selection-handoff" ||
    p.version !== 1 ||
    p.issuer !== trust.issuer ||
    p.audience !== trust.audience
  )
    throw Error("定制交接身份无效");
  if (
    !Number.isSafeInteger(trust.now) ||
    typeof p.issuedAt !== "number" ||
    !Number.isSafeInteger(p.issuedAt) ||
    typeof p.expiresAt !== "number" ||
    p.expiresAt !== p.issuedAt + 600 ||
    p.issuedAt > trust.now ||
    p.expiresAt <= trust.now
  )
    throw Error("定制交接凭证已过期或时间无效");
  const selection = obj(p.selection),
    validation = obj(p.validation),
    fulfillment = obj(p.fulfillment);
  strict(selection, [
    "version",
    "campaignId",
    "podProductId",
    "designRevision",
    "podSkuId",
    "designs",
  ]);
  if (
    selection.version !== 1 ||
    selection.campaignId !== binding.campaignId ||
    selection.podProductId !== binding.podProductId ||
    selection.designRevision !== binding.designRevision ||
    selection.podSkuId !== binding.podSkuId
  )
    throw Error("定制交接商品、规格或版本不匹配");
  if (
    validation.ok !== true ||
    validation.previewOnly !== true ||
    fulfillment.status !== "unverified" ||
    fulfillment.requiredProof !== "native-print-v1"
  )
    throw Error("仅接受未生产的原生预览交接");
  if (
    !Array.isArray(selection.designs) ||
    !Array.isArray(validation.designs) ||
    selection.designs.length !== validation.designs.length
  )
    throw Error("定制设计无效");
  const selections: Record<string, string> = {};
  const display: CustomizationSnapshot["display"] = [];
  for (const item of selection.designs) {
    const design = obj(item),
      artworkId = positive(design.artworkId),
      templateId = positive(design.templateId);
    strict(design, ["artworkId", "templateId", "answers"]);
    if (!Array.isArray(design.answers)) throw Error("定制答案无效");
    selections[`${artworkId}:template`] = String(templateId);
    for (const rawAnswer of design.answers) {
      const answer = obj(rawAnswer),
        layerId = positive(answer.layerId),
        type = String(answer.layerType),
        value = obj(answer.value);
      strict(answer, ["layerId", "layerType", "value"]);
      strict(
        value,
        type === "text" || type === "paragraph"
          ? ["text"]
          : type === "color"
            ? ["id", "color"]
            : ["id"],
      );
      if (!["text", "paragraph", "color", "image", "option"].includes(type))
        throw Error("未知答案类型");
      const k = `${artworkId}:${templateId}:${layerId}`;
      if (Object.hasOwn(selections, k)) throw Error("重复定制答案");
      const v = value.text ?? value.color ?? value.id ?? "";
      if (typeof v !== "string" && typeof v !== "number") throw Error("定制值无效");
      // Keep exact primitive value and IDs. Do not trust user-supplied labels.
      selections[k] = String(v);
      display.push({ label: `设计 ${artworkId} · 图层 ${layerId}`, value: String(v) });
    }
  }
  const digest = (value: unknown) =>
    createHash("sha256").update(canonicalRuntimeJson(value)).digest("hex");
  const snapshot: CustomizationSnapshot = {
    version: 1,
    campaignId: binding.campaignId,
    podProductId: binding.podProductId,
    designRevision: binding.designRevision,
    selections,
    display,
    production: {
      kind: "native-preview-handoff",
      status: "unverified",
      checkoutAllowed: false,
      hostProductId: binding.hostProductId,
      hostSkuId: binding.hostSkuId,
      artifactRevision: artifact.designRevision,
      assetsDigest: digest(artifact.assets),
      selectionDigest: digest(selection),
      selection,
      validation,
      requiredProof: "native-print-v1",
    },
  };
  customizationSnapshot.parse(snapshot);
  return {
    previewOnly: true,
    checkoutAllowed: false,
    lineKey: createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex"),
    snapshot,
  };
}
