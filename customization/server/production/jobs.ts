import { join } from "node:path";
import { open, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import type { ProductionConfig } from "./config.ts";
import {
  boundedRead,
  ensureDirectory,
  optionalJson,
  readJson,
  trustedDirectory,
  writeImmutable,
} from "./files.ts";
import {
  callback,
  digest,
  EVENT_ID,
  record,
  type OrderPaidEvent,
  type PrintOutput,
  type ProductionCallback,
} from "./protocol.ts";
import { MAX_PLAN_BYTES, type PrintPlan } from "./plan.ts";
import { canonicalRuntimeJson } from "../portable/runtime-artifact.ts";
export interface ProofManifest {
  v: 1;
  kind: "shoppaas.pod.native-print-proof";
  eventId: string;
  customizationId: string;
  designRevision: string;
  selectionDigest: string;
  snapshotDigest: string;
  profileDigest: string;
  assetsDigest: string;
  renderer: "native-artwork-svg-chromium-rgb-v1";
  outputs: (PrintOutput & { widthMm: number; heightMm: number })[];
}
export async function jobDirectory(config: ProductionConfig, eventId: string, create = false) {
  if (!EVENT_ID.test(eventId)) throw Error("invalid job identity");
  const root = await trustedDirectory(config.jobRoot);
  return create ? ensureDirectory(root, eventId) : trustedDirectory(join(root, eventId));
}
const json = (value: unknown) => Buffer.from(JSON.stringify(value));
export async function acceptJob(config: ProductionConfig, event: OrderPaidEvent) {
  const dir = await jobDirectory(config, event.eventId, true);
  await writeImmutable(dir, "event.json", Buffer.from(canonicalRuntimeJson(event)), 100_000);
  return dir;
}
/** Single local worker lock. A stale lock after process crash requires operator inspection and explicit removal; never steal a running lock. */
export async function lockJob(dir: string) {
  const path = join(dir, "worker.lock"),
    nonce = randomBytes(16).toString("hex");
  const fd = await open(path, "wx", 0o600);
  try {
    await fd.writeFile(
      JSON.stringify({
        pid: process.pid,
        nonce,
        startedAt: new Date().toISOString(),
      }),
    );
    await fd.sync();
  } finally {
    await fd.close();
  }
  return async () => {
    try {
      const lock = record(await readJson(path, 4096));
      if (lock.nonce === nonce) await unlink(path);
    } catch {
      /* Never remove another worker lock. */
    }
  };
}
export async function savePlan(dir: string, plan: PrintPlan) {
  const bytes = json(plan);
  await writeImmutable(dir, "plan.json", bytes, MAX_PLAN_BYTES);
  await writeImmutable(dir, "plan.sha256", Buffer.from(digest(bytes)), 128);
}
export async function loadPlan(config: ProductionConfig, eventId: string): Promise<PrintPlan> {
  const dir = await jobDirectory(config, eventId),
    bytes = await boundedRead(join(dir, "plan.json"), MAX_PLAN_BYTES);
  if (digest(bytes) !== (await boundedRead(join(dir, "plan.sha256"), 128)).toString("utf8"))
    throw Error("print plan integrity failed");
  const p = record(JSON.parse(bytes.toString("utf8")));
  if (
    p.v !== 1 ||
    record(p.event).eventId !== eventId ||
    !Array.isArray(p.regions) ||
    p.regions.length < 1 ||
    p.regions.length > 30
  )
    throw Error("invalid immutable render plan");
  return p as unknown as PrintPlan;
}
export async function persistStage(dir: string, value: ProductionCallback) {
  await writeImmutable(dir, `stage-${value.sequence}.json`, json(value), 100_000);
  return value;
}
export async function readStage(dir: string, seq: number): Promise<ProductionCallback | null> {
  return (await optionalJson(join(dir, `stage-${seq}.json`), 100_000)) as ProductionCallback | null;
}
export async function markDelivered(dir: string, stage: ProductionCallback) {
  await writeImmutable(dir, `sent-${stage.sequence}.sha256`, Buffer.from(digest(json(stage))), 128);
}
export async function delivered(dir: string, stage: ProductionCallback) {
  try {
    return (
      (await boundedRead(join(dir, `sent-${stage.sequence}.sha256`), 128)).toString("utf8") ===
      digest(json(stage))
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}
/** Server verifies native renderer output and labels the actual pixel raster with operator-approved DPI. */
export async function saveProof(
  dir: string,
  plan: PrintPlan,
  rasters: Map<number, Buffer>,
): Promise<ProofManifest> {
  const outputDir = await ensureDirectory(dir, "outputs"),
    outputs: ProofManifest["outputs"] = [];
  if (rasters.size !== plan.regions.length) throw Error("incomplete print raster set");
  for (const region of plan.regions) {
    const source = rasters.get(region.printAreaId);
    if (!source || source.length > 100_000_000) throw Error("missing bounded PNG");
    const meta = await sharp(source, {
      limitInputPixels: 40_000_000,
    }).metadata();
    if (
      meta.format !== "png" ||
      meta.width !== region.widthPx ||
      meta.height !== region.heightPx ||
      (meta.pages ?? 1) > 1
    )
      throw Error("native renderer output dimensions disagree");
    const bytes = await sharp(source, { limitInputPixels: 40_000_000 })
      .withMetadata({ density: region.dpi })
      .png()
      .toBuffer();
    const checked = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    if (
      checked.format !== "png" ||
      checked.width !== region.widthPx ||
      checked.height !== region.heightPx ||
      checked.density !== region.dpi ||
      bytes.length > 100_000_000
    )
      throw Error("PNG print metadata mismatch");
    const sha256 = digest(bytes),
      fileId = digest(`${plan.event.eventId}:${region.printAreaId}:${sha256}`).slice(0, 48);
    await writeImmutable(outputDir, fileId + ".png", bytes);
    outputs.push({
      fileId,
      sha256,
      mime: "image/png",
      bytes: bytes.length,
      widthPx: region.widthPx,
      heightPx: region.heightPx,
      dpi: region.dpi,
      artworkId: region.artworkId,
      templateId: region.templateId,
      printAreaId: region.printAreaId,
      widthMm: region.widthMm,
      heightMm: region.heightMm,
    });
  }
  const proof: ProofManifest = {
    v: 1,
    kind: "shoppaas.pod.native-print-proof",
    eventId: plan.event.eventId,
    customizationId: plan.event.customizationId,
    designRevision: plan.event.designRevision,
    selectionDigest: plan.event.selectionDigest,
    snapshotDigest: plan.event.snapshotDigest,
    profileDigest: plan.profileDigest,
    assetsDigest: plan.assetsDigest,
    renderer: "native-artwork-svg-chromium-rgb-v1",
    outputs,
  };
  await writeImmutable(dir, "proof.json", json(proof), 100_000);
  return proof;
}
export async function readProof(dir: string, plan: PrintPlan): Promise<ProofManifest | null> {
  const p = (await optionalJson(join(dir, "proof.json"), 100_000)) as ProofManifest | null;
  if (!p) return null;
  if (
    p.kind !== "shoppaas.pod.native-print-proof" ||
    p.v !== 1 ||
    p.eventId !== plan.event.eventId ||
    p.customizationId !== plan.event.customizationId ||
    p.designRevision !== plan.event.designRevision ||
    p.selectionDigest !== plan.event.selectionDigest ||
    p.snapshotDigest !== plan.event.snapshotDigest ||
    p.profileDigest !== plan.profileDigest ||
    p.assetsDigest !== plan.assetsDigest ||
    !Array.isArray(p.outputs) ||
    p.outputs.length !== plan.regions.length
  )
    throw Error("immutable print proof mismatch");
  const outputDir = await trustedDirectory(join(dir, "outputs"));
  for (const region of plan.regions) {
    const o = p.outputs.find((o) => o.printAreaId === region.printAreaId);
    if (
      !o ||
      !/^[a-f0-9]{48}$/.test(o.fileId) ||
      o.widthPx !== region.widthPx ||
      o.heightPx !== region.heightPx ||
      o.widthMm !== region.widthMm ||
      o.heightMm !== region.heightMm ||
      o.artworkId !== region.artworkId ||
      o.templateId !== region.templateId ||
      o.dpi !== region.dpi ||
      o.mime !== "image/png"
    )
      throw Error("proof region mismatch");
    const bytes = await boundedRead(join(outputDir, o.fileId + ".png"), 100_000_000);
    const meta = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
    if (
      bytes.length !== o.bytes ||
      digest(bytes) !== o.sha256 ||
      meta.format !== "png" ||
      meta.width !== o.widthPx ||
      meta.height !== o.heightPx ||
      meta.density !== o.dpi
    )
      throw Error("proof file changed");
  }
  return p;
}
export const proofCallback = (event: OrderPaidEvent, proof: ProofManifest) =>
  callback(event, 3, "outputs_reported", {
    outputs: proof.outputs.map(({ widthMm: _unused8666, heightMm: __, ...output }) => output),
  });
