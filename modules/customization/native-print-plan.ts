import "server-only";
import {
  parseNativeOrderPublication,
  type NativeOrderPublication,
} from "./product-presentation-digest";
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
  return { ...p, artifact, selection, profile } as NativeCheckoutProduction;
}
type AssetReader = (
  snapshot: RichNativePreviewSnapshot,
  key: string,
) => Promise<{ bytes: Buffer; mime: string }>;
export async function materializeNativePrintPlan(
  event: OrderPaidEvent,
  snapshot: CustomizationSnapshot,
  readAsset: AssetReader = serveRichNativeAsset,
) {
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
    // SVG/vector and exotic raster formats have not been verified for print.
    if (!/^(image\/(png|jpeg|webp)|font\/(woff2?|ttf|otf))$/.test(a.mime))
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
  return materializePrintPlan(
    event,
    artifact,
    p.selection,
    validateRuntimeSelection(artifact, p.selection),
    p.profile,
    assets,
    nativeDigest(p.artifact.assets),
  );
}
export const prepareNativeOrderPrintPlan = materializeNativePrintPlan;
