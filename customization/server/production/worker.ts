import {
  claimPath,
  callbackPath,
  callback,
  exactKeys,
  parsePaidEvent,
  record,
  signedHeaders,
  verifySignature,
  type EventPath,
  type OrderPaidEvent,
  type ProductionCallback,
  type FailureCode,
  EVENT_ID,
} from "./protocol.ts";
import { ensureDirectory, writeImmutable, trustedDirectory, optionalJson } from "./files.ts";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { canonicalRuntimeJson } from "../portable/runtime-artifact.ts";
import {
  acceptJob,
  delivered,
  lockJob,
  loadPlan,
  markDelivered,
  persistStage,
  readProof,
  readStage,
  savePlan,
  saveProof,
  proofCallback,
} from "./jobs.ts";
import { preparePrintPlan, ProductionError, type PrintPlan } from "./plan.ts";
import type { ProductionConfig } from "./config.ts";
import { renderWithBrowser } from "./browser-renderer.ts";

/** Worker pulls host outbox only; no host database connection, payment or provider call. */
async function requestHost(config: ProductionConfig, path: EventPath, value: unknown) {
  const raw = JSON.stringify(value),
    response = await fetch(config.hostOrigin + path, {
      method: "POST",
      headers: signedHeaders(config, "pod->mishop", path, raw),
      body: raw,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  if (!response.ok || !response.body) throw Error("host event request unavailable");
  const reader = response.body.getReader();
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      length += r.value.length;
      if (length > 200_000) throw Error("host response too large");
      chunks.push(r.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const text = Buffer.concat(chunks).toString("utf8"),
    verified = verifySignature(config, "mishop->pod", path, response.headers, text);
  if (!verified) throw Error("invalid signed host response");
  const nonces = await ensureDirectory(config.jobRoot, "response-nonces");
  // A signed response nonce must not be replayed, even after worker restart. Include unique random local marker so duplicate writes fail.
  const { randomBytes } = await import("node:crypto");
  await writeImmutable(
    nonces,
    verified.nonce + ".json",
    Buffer.from(
      JSON.stringify({
        timestamp: verified.timestamp,
        marker: randomBytes(16).toString("hex"),
      }),
    ),
    4096,
  );
  return record(JSON.parse(text));
}
export async function claimEvent(config: ProductionConfig) {
  const result = await requestHost(config, claimPath, { v: 1 });
  exactKeys(result, ["v", "event"]);
  if (result.v !== 1) throw Error("unknown claim response");
  return result.event === null ? null : parsePaidEvent(result.event);
}
export async function sendCallback(config: ProductionConfig, value: ProductionCallback) {
  const result = await requestHost(config, callbackPath, value);
  exactKeys(result, ["v", "accepted", "duplicate"]);
  if (result.v !== 1 || result.accepted !== true || typeof result.duplicate !== "boolean")
    throw Error("host callback not acknowledged");
}
export type Renderer = (config: ProductionConfig, plan: PrintPlan) => Promise<Map<number, Buffer>>;
function code(error: unknown, fallback: FailureCode): FailureCode {
  return error instanceof ProductionError ? error.code : fallback;
}
function sameStageIdentity(event: OrderPaidEvent, stage: ProductionCallback, seq: number) {
  return (
    stage.v === 1 &&
    stage.sequence === seq &&
    stage.eventId === event.eventId &&
    stage.customizationId === event.customizationId &&
    stage.designRevision === event.designRevision &&
    stage.selectionDigest === event.selectionDigest &&
    stage.snapshotDigest === event.snapshotDigest
  );
}
/** Durable event/job idempotency. Failed network delivery retains recorded phase; replay sends exact phase with fresh nonce. */
export async function processJob(
  config: ProductionConfig,
  event: OrderPaidEvent,
  renderer: Renderer = renderWithBrowser,
  sender: (config: ProductionConfig, stage: ProductionCallback) => Promise<void> = sendCallback,
) {
  event = parsePaidEvent(event);
  const dir = await acceptJob(config, event),
    unlock = await lockJob(dir);
  async function deliver(stage: ProductionCallback) {
    if (!(await delivered(dir, stage))) {
      await sender(config, stage);
      await markDelivered(dir, stage);
    }
  }
  async function publish(stage: ProductionCallback) {
    await persistStage(dir, stage);
    await deliver(stage);
    return stage;
  }
  function check(stage: ProductionCallback, sequence: number, allowed: string[]) {
    if (!sameStageIdentity(event, stage, sequence) || !allowed.includes(stage.status))
      throw Error("durable job stage identity mismatch");
    if (
      stage.status === "failed" &&
      ![
        "unsupported_design",
        "asset_missing",
        "renderer_error",
        "validation_failed",
        "internal",
      ].includes(stage.failureCode ?? "")
    )
      throw Error("durable failure code invalid");
  }
  try {
    const first = await readStage(dir, 1);
    if (first) {
      check(first, 1, ["accepted"]);
      await deliver(first);
    } else await publish(callback(event, 1, "accepted"));
    let second = await readStage(dir, 2);
    const third = await readStage(dir, 3);
    if (second) {
      check(second, 2, ["rendering", "failed"]);
      if (second.status === "failed") {
        if (third) throw Error("invalid terminal job");
        await deliver(second);
        return second;
      }
    }
    if (third) {
      if (!second) throw Error("missing rendering checkpoint");
      check(third, 3, ["outputs_reported", "failed"]);
      if (third.status === "failed") {
        await deliver(second);
        await deliver(third);
        return third;
      }
    }
    let plan: PrintPlan;
    try {
      // Once approved plan is durably persisted, retry uses that exact version
      // rather than reinterpreting a modified operator profile/current catalog.
      try {
        plan = await loadPlan(config, event.eventId);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        plan = await preparePrintPlan(event, config);
        await savePlan(dir, plan);
      }
      if (canonicalRuntimeJson(plan.event) !== canonicalRuntimeJson(event))
        throw Error("persisted job event mismatch");
    } catch (error) {
      if (third) throw error; // never replace previously issued terminal proof
      if (second) await deliver(second);
      return publish(
        callback(event, second ? 3 : 2, "failed", {
          failureCode: code(error, "validation_failed"),
        }),
      );
    }
    if (second) await deliver(second);
    else second = await publish(callback(event, 2, "rendering"));
    if (third) {
      const proof = await readProof(dir, plan);
      if (!proof || JSON.stringify(proofCallback(event, proof)) !== JSON.stringify(third))
        throw Error("terminal proof integrity mismatch");
      await deliver(third);
      return third;
    }
    let proof;
    try {
      proof =
        (await readProof(dir, plan)) ?? (await saveProof(dir, plan, await renderer(config, plan)));
    } catch (error) {
      return publish(
        callback(event, 3, "failed", {
          failureCode: code(error, "renderer_error"),
        }),
      );
    }
    return publish(proofCallback(event, proof));
  } finally {
    await unlock();
  }
}
/** Host acknowledges delivery at first accepted callback; interrupted local jobs
 * must resume before polling new host events, even after a process restart. */
export async function nextLocalJob(config: ProductionConfig): Promise<OrderPaidEvent | null> {
  const root = await trustedDirectory(config.jobRoot),
    entries = await readdir(root, { withFileTypes: true });
  if (entries.length > 100000) throw Error("production job store needs operator archive");
  for (const entry of entries
    .filter((e) => EVENT_ID.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || entry.isSymbolicLink())
      throw Error("untrusted production job entry");
    const dir = join(root, entry.name);
    const saved = await optionalJson(join(dir, "event.json"), 100_000);
    if (saved === null) {
      // A process may exit after mkdir but before atomic event commit. No callback
      // can have been sent yet. Allow re-claim rather than blocking the whole queue.
      const files = await readdir(dir);
      if (files.every((name) => name.startsWith(".tmp-"))) continue;
      throw Error("local job event missing with committed state");
    }
    const event = parsePaidEvent(saved);
    if (event.eventId !== entry.name) throw Error("local production event mismatch");
    const second = await readStage(dir, 2),
      third = await readStage(dir, 3);
    const terminal = third ?? (second?.status === "failed" ? second : null);
    if (terminal) {
      if (
        !sameStageIdentity(event, terminal, third ? 3 : 2) ||
        !["failed", "outputs_reported"].includes(terminal.status)
      )
        throw Error("local terminal stage mismatch");
      if (await delivered(dir, terminal)) continue;
    }
    return event;
  }
  return null;
}
export async function runOnce(config: ProductionConfig) {
  const event = (await nextLocalJob(config)) ?? (await claimEvent(config));
  return event ? processJob(config, event) : null;
}
