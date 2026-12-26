import { resolveNativeTextChoices } from "../../contracts/api/native-text-choices";
import { nativeUploadIdValid } from "../../contracts/api/native-buyer-upload";
import { createPrivateKey, sign } from "node:crypto";
import type {
  PodRuntimeArtifact,
  RuntimeSelection,
  RuntimeValidation,
} from "../../contracts/api/pod-runtime";
import {
  canonicalRuntimeJson,
  validateRuntimeArtifact,
  validateRuntimeSelection,
} from "./runtime-artifact.ts";

type Row = Record<string, unknown>;
const object = (v: unknown): Row => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("定制记录格式无效");
  return v as Row;
};
function keys(value: Row, allowed: string[]) {
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw Error("不允许客户端传入价格、资源地址或打印参数");
}
function id(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    throw Error("定制编号无效");
  return value;
}
/** Strict ID/text-only handoff, narrower than preview. Native condition validation
 * remains the authority. No user geometry, prices, URLs or client raster. */
export function canonicalHandoffSelection(
  artifact: PodRuntimeArtifact,
  raw: unknown,
): RuntimeSelection {
  const json = canonicalRuntimeJson(raw);
  if (Buffer.byteLength(json) > 100_000) throw Error("定制答案过大");
  const selection = object(JSON.parse(json));
  keys(selection, [
    "version",
    "campaignId",
    "podProductId",
    "designRevision",
    "podSkuId",
    "designs",
  ]);
  if (!Array.isArray(selection.designs) || selection.designs.length > 100) throw Error("设计无效");
  const designs = selection.designs
    .map((item) => {
      const design = object(item);
      keys(design, ["artworkId", "templateId", "answers"]);
      const artworkId = id(design.artworkId),
        templateId = id(design.templateId);
      const art = artifact.campaign.products[0].printAreas.find(
        (a) => a.artworkId === artworkId,
      )?.artwork;
      const templates = art?.document.simpleTemplates ?? art?.document.templates;
      const template = Array.isArray(templates)
        ? templates.find((t) => Number(object(t).tid ?? object(t).id) === templateId)
        : undefined;
      const layers = template && object(template).layers;
      if (!Array.isArray(layers) || !Array.isArray(design.answers) || design.answers.length > 100)
        throw Error("设计图层无效");
      // Validate defaults and capabilities against the released resource pools.
      // Unsupported dynamic types remain fail closed; no client URL/CSS accepted.
      for (const rawLayer of layers) {
        const layer = object(rawLayer),
          p = object(layer.property ?? {});
        const cfg = object(p.individuation_text ?? p.individuation_paragraph ?? {});
        if (["text", "paragraph"].includes(String(layer.type)) && cfg.inputType === 3)
          throw Error("Date rendering requires verification");
        if (["text", "paragraph"].includes(String(layer.type)))
          resolveNativeTextChoices(layer, art?.resources ?? [], {});
      }
      const answers = design.answers
        .map((item) => {
          const answer = object(item);
          keys(answer, ["layerId", "layerType", "value"]);
          const layerId = id(answer.layerId),
            layerType = String(answer.layerType);
          const value = object(answer.value ?? {});
          if (layerType === "text" || layerType === "paragraph") {
            keys(value, ["text", "fontId", "colorId", "color"]);
            const layer = layers.find(
              (l) => Number(object(l).layer_id ?? object(l).id) === layerId,
            );
            resolveNativeTextChoices(layer, art?.resources ?? [], value);
            if (typeof value.color === "string") value.color = value.color.toUpperCase();
            if (
              value.text !== undefined &&
              (typeof value.text !== "string" || value.text.length > 2000)
            )
              throw Error("文字无效");
          } else if (layerType === "image" || layerType === "option") {
            keys(value, layerType === "image" ? ["id", "uploadId"] : ["id"]);
            if (value.id !== undefined) id(value.id);
            if (
              value.uploadId !== undefined &&
              (!nativeUploadIdValid(value.uploadId) || value.id !== undefined)
            )
              throw Error("Invalid buyer upload answer");
          } else if (layerType === "color") {
            keys(value, ["id", "color"]);
            if (value.id !== undefined) id(value.id);
            if (
              value.color !== undefined &&
              (typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color))
            )
              throw Error("颜色无效");
            if (value.id !== undefined && value.color !== undefined) throw Error("颜色选择不明确");
            const layer = layers.find(
              (l) => Number(object(l).layer_id ?? object(l).id) === layerId,
            );
            const cfg = object(object(object(layer ?? {}).property ?? {}).base_color ?? {});
            if (
              (value.color !== undefined && cfg.colorOption !== 2) ||
              (value.id !== undefined && cfg.colorOption !== 1)
            )
              throw Error("颜色选择类型不匹配");
          } else throw Error("不支持的定制类型");
          return { layerId, layerType, value };
        })
        .sort((a, b) => a.layerId - b.layerId);
      return { artworkId, templateId, answers };
    })
    .sort((a, b) => a.artworkId - b.artworkId);
  const canonical = { ...selection, designs } as unknown as RuntimeSelection;
  if (selection.podSkuId !== undefined) id(selection.podSkuId);
  validateRuntimeSelection(artifact, canonical);
  return canonical;
}

export interface RuntimeHandoffPayload {
  kind: "shoppaas.pod.selection-handoff";
  version: 1;
  issuer: string;
  audience: string;
  issuedAt: number;
  expiresAt: number;
  selection: RuntimeSelection;
  validation: RuntimeValidation;
  fulfillment: { status: "unverified"; requiredProof: "native-print-v1" };
}
export function signRuntimeHandoff(
  rawArtifact: unknown,
  rawSelection: unknown,
  privateKeyPem: string,
  identity: { issuer: string; audience: string; now: number },
) {
  const artifact = validateRuntimeArtifact(rawArtifact);
  const selection = canonicalHandoffSelection(artifact, rawSelection);
  if (
    !/^[a-zA-Z0-9._-]{1,100}$/.test(identity.issuer) ||
    !/^[a-zA-Z0-9._-]{1,100}$/.test(identity.audience) ||
    !Number.isSafeInteger(identity.now)
  )
    throw Error("交接配置无效");
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "ed25519") throw Error("交接签名必须使用 Ed25519");
  const payload: RuntimeHandoffPayload = {
    kind: "shoppaas.pod.selection-handoff",
    version: 1,
    issuer: identity.issuer,
    audience: identity.audience,
    issuedAt: identity.now,
    expiresAt: identity.now + 600,
    selection,
    validation: validateRuntimeSelection(artifact, selection),
    fulfillment: { status: "unverified", requiredProof: "native-print-v1" },
  };
  return {
    payload,
    signature: sign(null, Buffer.from(canonicalRuntimeJson(payload)), key).toString("base64url"),
  };
}
