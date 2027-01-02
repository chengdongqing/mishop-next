import { quoteNativeFee, resolveNativeFeeSnapshot } from "./native-fee-quote";
import type { NativeFeeSnapshot } from "./native-fee-snapshot";
import "server-only";
import { presentationDigest, type NativeOrderPublication } from "./product-presentation-digest";
import { open, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { nativeCheckoutConfig } from "./checkout-mode";
import {
  localPrintBlockReasons,
  hasNativeLocalTest,
  type NativeLocalTest,
} from "./native-local-test";
import { readPublishedNativeRecord, readPublishedNativeSku } from "./published-customization";
import { validatePreviewSku } from "./published-preview-access";
import {
  validateRichNativeSelection,
  verifyRichNativePreview,
  restrictRichNativePreview,
  type RichNativePreviewSnapshot,
} from "./native-preview-rich";
import {
  nativeDigest,
  nativeLineKey,
  parseNativePrintProfile,
  materializeNativePrintPlan,
  type NativePrintProfile,
} from "./native-print-plan";
import { isNativeBuyerUploadLayer } from "@pod/contracts/api/native-buyer-upload";
import { buyerUploadSchemaReady, resolveBuyerUploadDescriptors } from "./buyer-upload-repository";
import type { BuyerUploadDescriptor } from "./buyer-upload-image";
import { customizationSnapshot } from "@/modules/cart/customization";
import type { CustomizationLine, CustomizationSnapshot } from "@/types/customization";
import { resolveNativeTextChoices } from "@pod/contracts/api/native-text-choices";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
import type { OrderPaidEvent } from "@pod/server/production/protocol";

async function readProfile(file: string): Promise<unknown> {
  const resolved = await realpath(file);
  if (!/^\/(?:private\/)?tmp\/mishop-native-[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.json$/.test(resolved))
    throw Error("invalid print profile location");
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > 100_000) throw Error("invalid print profile file");
    return JSON.parse(await handle.readFile("utf8"));
  } finally {
    await handle.close();
  }
}
export { resolveSkuPrintRegions } from "./product-print-regions";
import { resolveSkuPrintRegions } from "./product-print-regions";
export type NativeCheckoutBlockReason =
  | "checkout_off"
  | "publication"
  | "design"
  | "upload"
  | "print_profile"
  | "unavailable";

async function readPublishedCheckoutContext(
  productId: number,
  skuId: number,
  onBlocked?: (reason: NativeCheckoutBlockReason) => void,
) {
  const blocked = (reason: NativeCheckoutBlockReason) => {
    onBlocked?.(reason);
    return null;
  };
  const config = nativeCheckoutConfig();
  if (!config) return blocked("checkout_off");
  await validatePreviewSku(productId, skuId);
  const record = await readPublishedNativeRecord(productId);
  if (
    !record?.current ||
    !(await readPublishedNativeSku(record, skuId, config.mode !== "isolated_fixture"))
  )
    return blocked("publication");
  const fullArtifact = verifyRichNativePreview(record.preview);
  if (
    !fullArtifact?.validationAvailable ||
    fullArtifact.product.id !== productId ||
    fullArtifact.product.name !== record.product.name
  )
    return blocked("design");
  const choices = record.presentation.skuRules.find((r) => r.skuId === skuId)?.designs;
  const artifact = choices ? restrictRichNativePreview(fullArtifact, choices) : fullArtifact;
  if (!artifact.validationAvailable) return blocked("design");
  if (
    artifact.designs.some((a) =>
      a.document.templates.some(
        (t) =>
          Array.isArray(asRecord(t).layers) &&
          (asRecord(t).layers as unknown[]).some(isNativeBuyerUploadLayer),
      ),
    ) &&
    !(await buyerUploadSchemaReady())
  )
    return blocked("upload");
  const regions = resolveSkuPrintRegions(
    record.presentation.regions,
    artifact.designs.map((a) => a.id),
    skuId,
  );
  // Approved 030 publication provides actual physical profile; the previous isolated
  // fixture file is only allowed for the unconfigured default/no mapping path.
  const rawProfile = record.presentation.regions.length
    ? { v: 1, productId, designRevision: artifact.digest, regions }
    : choices || config.mode !== "isolated_fixture"
      ? null
      : await readProfile(config.profileFile);
  if (!rawProfile && config.mode !== "manual") return blocked("print_profile");
  let profile: NativePrintProfile | null = null;
  try {
    if (rawProfile) profile = parseNativePrintProfile(rawProfile, artifact);
    if (!profile && config.mode !== "manual") return blocked("print_profile");
  } catch (error) {
    if (config.mode !== "manual") {
      if (!onBlocked) throw error;
      return blocked("print_profile");
    }
  }
  const publication: NativeOrderPublication = {
    revision: record.publishedRevision,
    sourceArtifactDigest: fullArtifact.digest,
    presentationDigest: presentationDigest(record.presentation),
  };
  return { artifact, profile, publication };
}
export async function nativeCheckoutBlockReason(
  productId: number,
  skuId: number,
): Promise<NativeCheckoutBlockReason | null> {
  let reason: NativeCheckoutBlockReason = "unavailable";
  try {
    const result = await readPublishedCheckoutContext(productId, skuId, (value) => {
      reason = value;
    });
    return result ? null : reason;
  } catch {
    return reason;
  }
}

export async function nativeCheckoutReady(productId: number, skuId: number): Promise<boolean> {
  return (await nativeCheckoutBlockReason(productId, skuId)) === null;
}

const asRecord = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
function displaySnapshot(artifact: RichNativePreviewSnapshot, selection: RuntimeSelection) {
  const display: CustomizationSnapshot["display"] = [];
  const selections: CustomizationSnapshot["selections"] = {};
  for (const design of selection.designs) {
    const art = artifact.designs.find((a) => a.id === design.artworkId)!;
    const tpl = art.document.templates.find(
      (t) => Number(asRecord(t).tid ?? asRecord(t).id) === design.templateId,
    )!;
    const layers = asRecord(tpl).layers as Record<string, unknown>[];
    for (const answer of design.answers) {
      const layer = layers.find((l) => Number(l.layer_id ?? l.id) === answer.layerId)!;
      const value = asRecord(answer.value);
      const p = asRecord(layer.property);
      const labelValue =
        asRecord(p.individuation_text ?? p.individuation_image ?? p.base_color ?? p.base_option)
          .title ??
        layer.title ??
        layer.name;
      const label = (typeof labelValue === "string" ? labelValue.slice(0, 200) : "") || "定制选项";
      let text =
        typeof value.text === "string"
          ? value.text
          : typeof value.color === "string"
            ? value.color
            : "";
      if (typeof value.id === "number") {
        const resource = art.resources
          .flatMap((r) =>
            Array.isArray(asRecord(r).list) ? (asRecord(r).list as Record<string, unknown>[]) : [],
          )
          .find((r) => r.id === value.id);
        const labelValue = resource?.name ?? resource?.title;
        text = typeof labelValue === "string" ? labelValue : "已选择素材";
      }
      if (typeof value.uploadId === "string") text = "已上传图片";
      const key = `${design.artworkId}:${design.templateId}:${answer.layerId}`;
      selections[key] = JSON.stringify(value);
      display.push({ label, value: text });
      if (["text", "paragraph"].includes(answer.layerType)) {
        const style = resolveNativeTextChoices(layer, art.resources, value);
        if (style.font)
          display.push({ label: label + " · 字体", value: style.font.name.slice(0, 200) });
        if (style.material)
          display.push({ label: label + " · 工艺", value: style.material.name.slice(0, 200) });
        if (style.color) display.push({ label: label + " · 颜色", value: style.color });
      }
    }
  }
  return { selections, display };
}
export function buildNativeCheckoutLine(
  artifact: RichNativePreviewSnapshot,
  profile: NativePrintProfile | null,
  skuId: number,
  raw: unknown,
  publication?: NativeOrderPublication,
  uploads: BuyerUploadDescriptor[] = [],
  pricing?: NativeFeeSnapshot,
  manual = false,
): CustomizationLine {
  const selection = validateRichNativeSelection(artifact, raw);
  const snapshot: CustomizationSnapshot = {
    version: 1,
    campaignId: artifact.product.id,
    podProductId: artifact.product.id,
    designRevision: artifact.digest,
    ...displaySnapshot(artifact, selection),
    production: {
      kind: "mishop.native-checkout",
      version: 1,
      hostProductId: artifact.product.id,
      hostSkuId: skuId,
      artifact,
      selection,
      profile,
      ...(manual ? { fulfillment: "manual" } : {}),
      ...(publication ? { publication } : {}),
      ...(uploads.length ? { uploads } : {}),
      ...(pricing ? { pricing } : {}),
      selectionDigest: nativeDigest(selection),
      profileDigest: nativeDigest(profile),
    },
  };
  if (!customizationSnapshot.safeParse(snapshot).success) throw Error("native snapshot too large");
  return { lineKey: nativeLineKey(snapshot), snapshot };
}
/** Preflight print materialization only, no paid event persisted or output generated. */
function preflightEvent(line: CustomizationLine, skuId: number): OrderPaidEvent {
  const snapshot = line.snapshot;
  return {
    v: 1,
    eventId: "00000000-0000-0000-0000-000000000000",
    type: "order.paid",
    occurredAt: "1970-01-01T00:00:00.000Z",
    orderId: 1,
    orderItemId: 1,
    hostProductId: snapshot.podProductId,
    hostSkuId: skuId,
    quantity: 1,
    campaignId: snapshot.campaignId,
    podProductId: snapshot.podProductId,
    designRevision: snapshot.designRevision,
    customizationId: line.lineKey.slice(0, 48),
    selectionDigest: String(snapshot.production!.selectionDigest),
    snapshotDigest: line.lineKey,
  };
}
type NativeCheckoutInput = {
  productId: number;
  skuId: number;
  revision: string;
  selection: unknown;
  userId?: number;
  guest?: import("./guest-owner").GuestOwner;
};
export type NativeCheckoutFailure =
  | "version"
  | "selection"
  | "upload"
  | "fee"
  | "print_resolution"
  | "print_unverified"
  | "unavailable";
export const nativeCheckoutErrorMessages: Record<NativeCheckoutFailure, string> = {
  version: "个性化设计版本已更新，请刷新重试",
  selection: "请核对必填项、文字长度或可选资源",
  upload: "上传图片未通过校验，请重新上传",
  fee: "定制报价已变化，请重新确认",
  print_resolution: "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家",
  print_unverified: "当前设计效果尚未通过印刷验证，请联系商家",
  unavailable: "定制服务暂不可用，请稍后重试",
};
/** Static reason vocabulary. Never expose arbitrary errors or input to logs. */
const printDiagnosticCodes: Record<string, string> = {
  "source image resolution below print DPI": "source_resolution",
  "shared image chains require a verifier": "shared_image",
  "only verified hex color choices are supported": "print_color",
  "print physical aspect ratio differs from artwork": "print_aspect",
  "job exceeds print raster budget": "raster_budget",
  "explicit RGB print region and size required": "print_region",
  "no printable visible layer": "empty_print",
  "font family maps to multiple files": "font_ambiguous",
  "nested groups need a production transform verifier": "nested_groups",
  "unverified layer geometry or effects": "layer_geometry",
  "unverified image crop/reposition/shared transform": "image_transform",
  "image aspect ratio/crop requires verified native reposition": "image_aspect",
  "clipart resource dimensions differ from authenticated source image": "clipart_dimensions",
  "unresolved clipart option": "clipart_option",
  "unresolved clipart group option": "clipart_group",
  "text effects/autosize/shared/date require production verification": "text_effects",
  "production text requires vetted glyph coverage (ASCII profile v1)": "text_glyph_profile",
  "blank/default native text needs production parity": "text_blank",
  "approved font lacks a printable glyph": "font_glyph",
  "text requires an approved embedded font file": "font_asset",
  "Released font selection is not an approved font asset": "font_asset",
  "approved raster asset unavailable": "raster_asset",
  "production asset integrity failed": "asset_integrity",
  "production asset budget exceeded": "asset_budget",
  "embedded print assets exceed job budget": "asset_budget",
  "unsupported production asset format": "asset_format",
  "Buyer upload integrity failed": "buyer_upload_integrity",
  "Buyer print dimensions changed": "buyer_upload_dimensions",
};
export function nativePrintDiagnostic(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const code = Object.hasOwn(printDiagnosticCodes, error.message)
    ? printDiagnosticCodes[error.message]
    : "unknown";
  const e = error as Error & { artworkId?: number; templateId?: number; layerId?: number };
  const context = ["artworkId", "templateId", "layerId"].flatMap((k) => {
    const v = e[k as "artworkId" | "templateId" | "layerId"];
    return Number.isSafeInteger(v) && Number(v) > 0 ? [`${k}=${v}`] : [];
  });
  return [code, ...context].join(" ");
}
/** Expose only known reason codes. No buyer input, private URLs, SQL or raw exceptions. */
export async function resolveNativeCheckoutSnapshotDetailed({
  productId,
  skuId,
  revision,
  selection,
  userId,
  guest,
}: NativeCheckoutInput): Promise<
  | { ok: true; line: CustomizationLine }
  | { ok: false; reason: NativeCheckoutFailure; diagnostic?: string }
> {
  let stage: NativeCheckoutFailure = "unavailable";
  try {
    const config = nativeCheckoutConfig();
    const doc = await readPublishedCheckoutContext(productId, skuId);
    if (!config || !doc || doc.artifact.digest !== revision)
      return { ok: false, reason: "version" };
    stage = "selection";
    const validated = validateRichNativeSelection(doc.artifact, selection);
    stage = "upload";
    const uploads = await resolveBuyerUploadDescriptors(
      userId,
      doc.artifact,
      skuId,
      validated,
      guest,
    );
    stage = "fee";
    const pricing = await resolveNativeFeeSnapshot(doc.artifact, skuId, validated);
    stage = "selection";
    const line = buildNativeCheckoutLine(
      doc.artifact,
      doc.profile,
      skuId,
      selection,
      doc.publication,
      uploads,
      pricing,
      config.mode === "manual",
    );
    if (!doc.profile && config.mode === "manual") return { ok: true, line };
    stage = "print_unverified";
    let localTest: NativeLocalTest | undefined;
    try {
      await materializeNativePrintPlan(preflightEvent(line, skuId), line.snapshot);
      if (config.mode === "local_development") localTest = { v: 1, printStatus: "verified" };
    } catch (error) {
      // Only known unsupported, already-authenticated print geometry/quality
      // failures. A local test does not create or claim a print result. Unknown,
      // missing or unapproved assets and invalid selection remain hard failures.
      const diagnostic = nativePrintDiagnostic(error).split(" ")[0];
      const reason = localPrintBlockReasons.find((code) => code === diagnostic);
      const unsupported =
        error instanceof Error &&
        error.name === "ProductionError" &&
        (error as Error & { code?: string }).code === "unsupported_design";
      if (
        config.mode === "manual" &&
        ((unsupported &&
          ((reason && reason !== "clipart_dimensions") ||
            [
              "shared_image",
              "print_color",
              "print_aspect",
              "raster_budget",
              "print_region",
              "empty_print",
              "font_ambiguous",
            ].includes(diagnostic))) ||
          diagnostic === "asset_format")
      ) {
        // The source asset digest has matched already. Missing or mismatched
        // assets and invalid ownership/selection are still checkout errors.
        line.snapshot.production = { ...line.snapshot.production, manualPrintIssue: diagnostic };
        if (!customizationSnapshot.safeParse(line.snapshot).success)
          throw Error("invalid manual snapshot");
        line.lineKey = nativeLineKey(line.snapshot);
      } else if (config.mode === "local_development" && unsupported && reason) {
        localTest = { v: 1, printStatus: "blocked", reason };
      } else {
        throw error;
      }
    }
    if (localTest) {
      line.snapshot.production = { ...line.snapshot.production, localTest };
      if (!customizationSnapshot.safeParse(line.snapshot).success)
        throw Error("invalid local snapshot");
      line.lineKey = nativeLineKey(line.snapshot);
    }
    return { ok: true, line };
  } catch (error) {
    if (stage === "print_unverified") {
      const diagnostic = nativePrintDiagnostic(error);
      return {
        ok: false,
        reason: diagnostic.startsWith("source_resolution")
          ? "print_resolution"
          : "print_unverified",
        diagnostic,
      };
    }
    return { ok: false, reason: stage };
  }
}
export async function resolveNativeCheckoutSnapshot(
  input: NativeCheckoutInput,
): Promise<CustomizationLine | null> {
  const result = await resolveNativeCheckoutSnapshotDetailed(input);
  return result.ok ? result.line : null;
}
type NativeRevalidationInput = {
  userId?: number;
  productId: number;
  skuId: number;
  lineKey: string;
  snapshot: CustomizationSnapshot;
};
export async function revalidateNativeCheckoutSnapshotDetailed({
  productId,
  skuId,
  lineKey,
  snapshot,
  userId,
}: NativeRevalidationInput): Promise<{ ok: true } | { ok: false; reason: NativeCheckoutFailure }> {
  if (hasNativeLocalTest(snapshot) && nativeCheckoutConfig()?.mode !== "local_development")
    return { ok: false, reason: "unavailable" };
  if (snapshot.production?.kind !== "mishop.native-checkout" || nativeLineKey(snapshot) !== lineKey)
    return { ok: false, reason: "selection" };
  const latest = await resolveNativeCheckoutSnapshotDetailed({
    productId,
    skuId,
    revision: snapshot.designRevision,
    selection: snapshot.production.selection,
    userId,
  });
  if (!latest.ok) return latest;
  return latest.line.lineKey === lineKey ? { ok: true } : { ok: false, reason: "version" };
}
export async function revalidateNativeCheckoutSnapshot(
  input: NativeRevalidationInput,
): Promise<boolean> {
  return (await revalidateNativeCheckoutSnapshotDetailed(input)).ok;
}

export async function quoteCurrentNativeSelection({
  productId,
  skuId,
  revision,
  selection,
  quantity,
}: {
  productId: number;
  skuId: number;
  revision: string;
  selection: unknown;
  quantity: number;
}) {
  const doc = await readPublishedCheckoutContext(productId, skuId);
  if (!doc || doc.artifact.digest !== revision) return null;
  return quoteNativeFee(
    doc.artifact,
    skuId,
    validateRichNativeSelection(doc.artifact, selection),
    quantity,
  );
}
