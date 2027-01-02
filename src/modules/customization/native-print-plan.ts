import "server-only";
import {
  parseNativeOrderPublication,
  type NativeOrderPublication,
} from "./product-presentation-digest";
import {
  hasNativeLocalTest,
  localTestPrintEligible,
  parseNativeLocalTest,
  type NativeLocalTest,
} from "./native-local-test";
import { nativeUploadShape, verifiedUploadPlacement } from "@pod/contracts/api/native-buyer-upload";
import { buyerUploadDescriptorSchema, type BuyerUploadDescriptor } from "./buyer-upload-image";
import { readFrozenBuyerPrint } from "./buyer-upload-repository";
import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  canonicalRuntimeJson,
  validateRuntimeSelection,
} from "@pod/server/portable/runtime-artifact";
import { materializePrintPlan, printProfile, type LoadedAsset } from "@pod/server/production/plan";
import type { OrderPaidEvent } from "@pod/server/production/protocol";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
import { customizationSnapshot, snapshotIdentity } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import {
  richNativeArtifact,
  serveRichNativeAsset,
  validateRichNativeSelection,
  verifyRichNativePreview,
  type RichNativePreviewSnapshot,
} from "./native-preview-rich";

export const nativeDigest = (value: unknown) =>
  createHash("sha256").update(canonicalRuntimeJson(value)).digest("hex");
export const nativeSelectionDigest = nativeDigest;
export const nativeSnapshotDigest = (snapshot: CustomizationSnapshot) =>
  createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex");
export const nativeLineKey = nativeSnapshotDigest;

export type NativePrintProfile = {
  v: 1;
  designRevision: string;
  regions: { printAreaId: number; widthMm: number; heightMm: number; dpi: number }[];
};
export function parseNativePrintProfile(
  raw: unknown,
  snapshot: RichNativePreviewSnapshot,
): NativePrintProfile {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("invalid print profile");
  const { productId, ...profile } = raw as Record<string, unknown>;
  if (productId !== snapshot.product.id) throw Error("wrong profile product");
  const regions = printProfile(profile, snapshot.digest);
  if (
    regions.length !== snapshot.designs.length ||
    !snapshot.designs.every((d) => regions.some((r) => r.printAreaId === d.id))
  )
    throw Error("profile must cover exactly every artwork");
  return profile as NativePrintProfile;
}
export type NativeCheckoutProduction = {
  kind: "mishop.native-checkout";
  version: 1;
  hostProductId: number;
  hostSkuId: number;
  artifact: RichNativePreviewSnapshot;
  selection: RuntimeSelection;
  profile: NativePrintProfile;
  selectionDigest: string;
  profileDigest: string;
  publication?: NativeOrderPublication;
  uploads?: BuyerUploadDescriptor[];
  localTest?: NativeLocalTest;
};
export function readNativeCheckoutProduction(
  snapshot: CustomizationSnapshot,
): NativeCheckoutProduction {
  if (!customizationSnapshot.safeParse(snapshot).success) throw Error("invalid snapshot");
  const p = snapshot.production;
  if (
    !p ||
    p.kind !== "mishop.native-checkout" ||
    p.version !== 1 ||
    !Number.isSafeInteger(p.hostSkuId) ||
    Number(p.hostSkuId) <= 0 ||
    p.hostProductId !== snapshot.podProductId ||
    p.hostProductId !== snapshot.campaignId
  )
    throw Error("invalid production binding");
  if (hasNativeLocalTest(snapshot) && !parseNativeLocalTest(p.localTest))
    throw Error("invalid local test marker");
  if (p.publication !== undefined && !parseNativeOrderPublication(p.publication))
    throw Error("invalid publication binding");
  const artifact = verifyRichNativePreview(p.artifact);
  if (
    !artifact ||
    artifact.product.id !== p.hostProductId ||
    artifact.digest !== snapshot.designRevision
  )
    throw Error("invalid frozen artifact");
  const selection = validateRichNativeSelection(artifact, p.selection);
  const profile = parseNativePrintProfile(
    { ...(p.profile as NativePrintProfile), productId: artifact.product.id },
    artifact,
  );
  if (nativeDigest(selection) !== p.selectionDigest || nativeDigest(profile) !== p.profileDigest)
    throw Error("invalid production digest");
  const uploads =
    p.uploads === undefined
      ? []
      : Array.isArray(p.uploads) && p.uploads.length <= 10
        ? p.uploads.map((raw) => buyerUploadDescriptorSchema.parse(raw))
        : null;
  if (!uploads) throw Error("Invalid upload snapshot");
  const expected = selection.designs.flatMap((design) =>
    design.answers.flatMap((answer) =>
      typeof answer.value?.uploadId === "string"
        ? [
            {
              uploadId: answer.value.uploadId,
              placement: answer.value.placement,
              artworkId: design.artworkId,
              templateId: design.templateId,
              layerId: answer.layerId,
            },
          ]
        : [],
    ),
  );
  if (uploads.length !== expected.length) throw Error("Unbound buyer upload snapshot");
  for (const wanted of expected) {
    const matches = uploads.filter(
      (u) =>
        u.uploadId === wanted.uploadId &&
        u.artworkId === wanted.artworkId &&
        u.templateId === wanted.templateId &&
        u.layerId === wanted.layerId &&
        u.productId === artifact.product.id &&
        u.skuId === p.hostSkuId &&
        u.designRevision === artifact.digest,
    );
    if (matches.length !== 1) throw Error("Unbound buyer upload snapshot");
    if (wanted.placement !== undefined) verifiedUploadPlacement(wanted.placement, matches[0]);
  }
  return {
    ...p,
    artifact,
    selection,
    profile,
    ...(uploads.length ? { uploads } : {}),
  } as NativeCheckoutProduction;
}
type AssetReader = (
  snapshot: RichNativePreviewSnapshot,
  key: string,
) => Promise<{ bytes: Buffer; mime: string }>;
export async function materializeNativePrintPlan(
  event: OrderPaidEvent,
  snapshot: CustomizationSnapshot,
  readAsset: AssetReader = serveRichNativeAsset,
  readUpload: typeof readFrozenBuyerPrint = readFrozenBuyerPrint,
  operator?: "local-test" | "manual",
) {
  if (
    hasNativeLocalTest(snapshot) &&
    (operator !== "local-test" || !localTestPrintEligible(snapshot.production?.localTest))
  )
    throw Error("local simulated customization is permanently ineligible for production print");
  const p = readNativeCheckoutProduction(snapshot);
  if (
    event.hostProductId !== p.hostProductId ||
    event.hostSkuId !== p.hostSkuId ||
    event.campaignId !== snapshot.campaignId ||
    event.podProductId !== snapshot.podProductId ||
    event.designRevision !== snapshot.designRevision ||
    event.selectionDigest !== p.selectionDigest ||
    event.snapshotDigest !== nativeSnapshotDigest(snapshot) ||
    event.customizationId !== nativeLineKey(snapshot).slice(0, 48)
  )
    throw Error("paid event does not match frozen order snapshot");
  const artifact = richNativeArtifact(p.artifact);
  const assets = new Map<string, LoadedAsset>();
  const libraryShapeRefs = new Set<string>();
  for (const design of p.artifact.designs)
    for (const template of design.document.templates)
      for (const layer of Array.isArray(template.layers) ? template.layers : []) {
        if (!layer || typeof layer !== "object" || Array.isArray(layer)) continue;
        const property = layer.property;
        if (!property || typeof property !== "object" || Array.isArray(property)) continue;
        const shape = nativeUploadShape(property.imageUpload);
        if (shape?.type === 1) libraryShapeRefs.add(shape.libraryShapeUrl);
      }
  let total = 0;
  for (const a of p.artifact.assets) {
    total += a.bytes;
    if (total > 64 * 1024 * 1024) throw Error("production asset budget exceeded");
    const loaded = await readAsset(p.artifact, a.publicKey);
    if (
      loaded.mime !== a.mime ||
      loaded.bytes.length !== a.bytes ||
      createHash("sha256").update(loaded.bytes).digest("hex") !== a.sha256
    )
      throw Error("production asset integrity failed");
    // The repository-provisioned shape library is a vetted alpha-mask source;
    // all other vector or exotic assets remain unsupported for print.
    const libraryMask =
      a.kind === "builtin" &&
      a.mime === "image/svg+xml" &&
      /^\/pod-shapes\/\d+\.svg$/.test(a.source) &&
      libraryShapeRefs.has(a.source);
    if (!libraryMask && !/^(image\/(png|jpeg|webp)|font\/(woff2?|ttf|otf))$/.test(a.mime))
      throw Error("unsupported production asset format");
    const meta: { width?: number; height?: number } = a.mime.startsWith("image/")
      ? await sharp(loaded.bytes, { limitInputPixels: 40_000_000 }).metadata()
      : {};
    assets.set(a.source, {
      data: `data:${a.mime};base64,${loaded.bytes.toString("base64")}`,
      mime: a.mime,
      sha256: a.sha256,
      width: meta.width,
      height: meta.height,
    });
  }
  for (const upload of p.uploads ?? []) {
    const preflight = event.eventId === "00000000-0000-0000-0000-000000000000";
    const bytes = await readUpload(
      upload,
      preflight ? undefined : { orderId: event.orderId, orderItemId: event.orderItemId },
    );
    total += bytes.length;
    if (
      total > 64 * 1024 * 1024 ||
      createHash("sha256").update(bytes).digest("hex") !== upload.printSha256
    )
      throw Error("Buyer upload integrity failed");
    const meta = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
    if (meta.format !== "png" || meta.width !== upload.width || meta.height !== upload.height)
      throw Error("Buyer print dimensions changed");
    assets.set("buyer-upload:" + upload.uploadId, {
      data: `data:image/png;base64,${bytes.toString("base64")}`,
      mime: "image/png",
      sha256: upload.printSha256,
      width: upload.width,
      height: upload.height,
    });
  }
  return materializePrintPlan(
    event,
    artifact,
    p.selection,
    validateRuntimeSelection(artifact, p.selection),
    p.profile,
    assets,
    nativeDigest(p.uploads?.length ? [p.artifact.assets, p.uploads] : p.artifact.assets),
    { manualQualityReview: !!operator },
  );
}
export const prepareNativeOrderPrintPlan = materializeNativePrintPlan;

/** Only the local admin job may select this path after checking its receipt. */
export function prepareLocalTestOrderPrintPlan(
  event: OrderPaidEvent,
  snapshot: CustomizationSnapshot,
) {
  if (!localTestPrintEligible(snapshot.production?.localTest))
    throw Error("Local test print profile is not verified");
  return materializeNativePrintPlan(event, snapshot, undefined, undefined, "local-test");
}

export function prepareManualOrderPrintPlan(
  event: OrderPaidEvent,
  snapshot: CustomizationSnapshot,
) {
  return materializeNativePrintPlan(event, snapshot, undefined, undefined, "manual");
}
