import "server-only";
import { presentationDigest, type NativeOrderPublication } from "./product-presentation-digest";
import { open, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { nativeCheckoutTestConfig } from "./checkout-readiness";
import { readPublishedNativeRecord } from "./public-product";
import { validatePreviewSku } from "./native-preview-public";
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
import { customizationSnapshot } from "@/modules/cart/customization";
import type { CustomizationLine, CustomizationSnapshot } from "@/types/customization";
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
async function current(productId: number, skuId: number) {
  const config = nativeCheckoutTestConfig();
  if (!config) return null;
  await validatePreviewSku(productId, skuId);
  const record = await readPublishedNativeRecord(productId);
  if (!record?.current || record.revision !== record.publishedRevision) return null;
  const fullArtifact = verifyRichNativePreview(record.preview);
  if (
    !fullArtifact?.validationAvailable ||
    fullArtifact.product.id !== productId ||
    fullArtifact.product.name !== record.product.name
  )
    return null;
  const choices = record.presentation.skuRules.find((r) => r.skuId === skuId)?.designs;
  const artifact = choices ? restrictRichNativePreview(fullArtifact, choices) : fullArtifact;
  if (!artifact.validationAvailable) return null;
  const regions = record.presentation.regions
    .filter((r) => artifact.designs.some((a) => a.id === r.artworkId))
    .map((r) => ({
      printAreaId: r.artworkId,
      widthMm: r.widthMm,
      heightMm: r.heightMm,
      dpi: r.dpi,
    }));
  // Approved 030 publication provides actual physical profile; the previous isolated
  // fixture file is only allowed for the unconfigured default/no mapping path.
  const rawProfile = record.presentation.regions.length
    ? { v: 1, productId, designRevision: artifact.digest, regions }
    : choices
      ? null
      : await readProfile(config.profileFile);
  if (!rawProfile) return null;
  const profile = parseNativePrintProfile(rawProfile, artifact);
  const publication: NativeOrderPublication = {
    revision: record.publishedRevision,
    sourceArtifactDigest: fullArtifact.digest,
    presentationDigest: presentationDigest(record.presentation),
  };
  return { artifact, profile, publication };
}
export async function nativeCheckoutReady(productId: number, skuId: number): Promise<boolean> {
  try {
    return !!(await current(productId, skuId));
  } catch {
    return false;
  }
}

const obj = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
function displaySnapshot(artifact: RichNativePreviewSnapshot, selection: RuntimeSelection) {
  const display: CustomizationSnapshot["display"] = [];
  const selections: CustomizationSnapshot["selections"] = {};
  for (const design of selection.designs) {
    const art = artifact.designs.find((a) => a.id === design.artworkId)!;
    const tpl = art.document.templates.find(
      (t) => Number(obj(t).tid ?? obj(t).id) === design.templateId,
    )!;
    const layers = obj(tpl).layers as Record<string, unknown>[];
    for (const answer of design.answers) {
      const layer = layers.find((l) => Number(l.layer_id ?? l.id) === answer.layerId)!;
      const value = obj(answer.value);
      const p = obj(layer.property);
      const labelValue =
        obj(p.individuation_text ?? p.individuation_image ?? p.base_color ?? p.base_option).title ??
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
            Array.isArray(obj(r).list) ? (obj(r).list as Record<string, unknown>[]) : [],
          )
          .find((r) => r.id === value.id);
        const labelValue = resource?.name ?? resource?.title;
        text = typeof labelValue === "string" ? labelValue : String(value.id);
      }
      const key = `${design.artworkId}:${design.templateId}:${answer.layerId}`;
      selections[key] = JSON.stringify(value);
      display.push({ label, value: text });
    }
  }
  return { selections, display };
}
export function buildNativeCheckoutLine(
  artifact: RichNativePreviewSnapshot,
  profile: NativePrintProfile,
  skuId: number,
  raw: unknown,
  publication?: NativeOrderPublication,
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
      ...(publication ? { publication } : {}),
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
export async function resolveNativeCheckoutSnapshot({
  productId,
  skuId,
  revision,
  selection,
}: {
  productId: number;
  skuId: number;
  revision: string;
  selection: unknown;
}): Promise<CustomizationLine | null> {
  try {
    const doc = await current(productId, skuId);
    if (!doc || doc.artifact.digest !== revision) return null;
    const line = buildNativeCheckoutLine(
      doc.artifact,
      doc.profile,
      skuId,
      selection,
      doc.publication,
    );
    await materializeNativePrintPlan(preflightEvent(line, skuId), line.snapshot);
    return line;
  } catch {
    return null;
  }
}
export async function revalidateNativeCheckoutSnapshot({
  productId,
  skuId,
  lineKey,
  snapshot,
}: {
  productId: number;
  skuId: number;
  lineKey: string;
  snapshot: CustomizationSnapshot;
}): Promise<boolean> {
  if (snapshot.production?.kind !== "mishop.native-checkout" || nativeLineKey(snapshot) !== lineKey)
    return false;
  const latest = await resolveNativeCheckoutSnapshot({
    productId,
    skuId,
    revision: snapshot.designRevision,
    selection: snapshot.production.selection,
  });
  return latest?.lineKey === lineKey;
}
