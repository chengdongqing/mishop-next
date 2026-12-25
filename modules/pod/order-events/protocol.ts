import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const claimPath = "/api/plugins/pod/order-events/claim";
export const callbackPath = "/api/plugins/pod/order-events/callback";
export type EventPath = typeof claimPath | typeof callbackPath;
export type EventDirection = "pod->mishop" | "mishop->pod";
export interface EventConfig {
  hostOrigin: string;
  podOrigin: string;
  secret: string;
}
const localOrigin = (input: string | undefined) => {
  if (!input) return null;
  try {
    const u = new URL(input);
    return u.origin === input &&
      u.port &&
      ["http:", "https:"].includes(u.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)
      ? u
      : null;
  } catch {
    return null;
  }
};
export function eventConfig(
  env: Record<string, string | undefined> = process.env,
): EventConfig | null {
  if (
    env.NODE_ENV !== "development" ||
    env.VERCEL ||
    env.MISHOP_POD_ORDER_EVENTS_ENABLED !== "true" ||
    env.MISHOP_POD_ORDER_EVENTS_SCHEMA_READY !== "true"
  )
    return null;
  const host = localOrigin(env.MISHOP_POD_EVENT_HOST_ORIGIN),
    pod = localOrigin(env.MISHOP_POD_EVENT_POD_ORIGIN);
  const secret = env.MISHOP_POD_EVENT_SECRET;
  if (
    !host ||
    !pod ||
    host.origin === pod.origin ||
    host.hostname !== pod.hostname ||
    host.protocol !== pod.protocol ||
    !secret ||
    !/^[A-Za-z0-9_-]{32,512}$/.test(secret) ||
    secret === env.AUTH_SECRET ||
    secret === env.NEXTAUTH_SECRET ||
    secret === env.MISHOP_POD_SSO_SECRET
  )
    return null;
  return { hostOrigin: host.origin, podOrigin: pod.origin, secret };
}
export function actualEventHost(request: Request, config: EventConfig, path: EventPath) {
  try {
    const u = new URL(request.url),
      host = new URL(config.hostOrigin);
    return (
      request.method === "POST" &&
      u.pathname === path &&
      !u.search &&
      !u.hash &&
      (request.headers.get("host") ?? u.host) === host.host &&
      u.protocol === host.protocol
    );
  } catch {
    return false;
  }
}
export const digest = (body: string | Uint8Array) =>
  createHash("sha256").update(body).digest("hex");
const hex64 = z.string().regex(/^[a-f0-9]{64}$/),
  opaque = z.string().regex(/^[a-f0-9]{48}$/),
  id = z.number().int().positive().max(2147483647);
export const eventIdSchema = z.string().uuid();
export const eventSchema = z
  .object({
    v: z.literal(1),
    eventId: eventIdSchema,
    type: z.literal("order.paid"),
    occurredAt: z.iso.datetime(),
    orderId: id,
    orderItemId: id,
    hostProductId: id,
    hostSkuId: id,
    quantity: id,
    campaignId: id,
    podProductId: id,
    designRevision: hex64,
    customizationId: opaque,
    selectionDigest: hex64,
    snapshotDigest: hex64,
  })
  .strict();
export type OrderPaidEvent = z.infer<typeof eventSchema>;
export const claimSchema = z.object({ v: z.literal(1) }).strict();
export const claimResponseSchema = z
  .object({ v: z.literal(1), event: eventSchema.nullable() })
  .strict();
export const outputSchema = z
  .object({
    fileId: opaque,
    sha256: hex64,
    mime: z.literal("image/png"),
    bytes: id.max(100_000_000),
    widthPx: id.max(24000),
    heightPx: id.max(24000),
    dpi: id.max(1200),
    artworkId: id,
    templateId: id,
    printAreaId: id,
  })
  .strict()
  .refine((o) => o.widthPx * o.heightPx <= 100_000_000);
export const callbackSchema = z
  .object({
    v: z.literal(1),
    eventId: eventIdSchema,
    customizationId: opaque,
    designRevision: hex64,
    selectionDigest: hex64,
    snapshotDigest: hex64,
    sequence: z.number().int().min(1).max(100),
    status: z.enum(["accepted", "rendering", "outputs_reported", "failed"]),
    outputs: z.array(outputSchema).min(1).max(30).optional(),
    failureCode: z
      .enum([
        "unsupported_design",
        "asset_missing",
        "renderer_error",
        "validation_failed",
        "internal",
      ])
      .optional(),
  })
  .strict()
  .superRefine((v, c) => {
    if ((v.status === "outputs_reported") !== Boolean(v.outputs))
      c.addIssue({ code: "custom", message: "invalid outputs", path: ["outputs"] });
    if ((v.status === "failed") !== Boolean(v.failureCode))
      c.addIssue({ code: "custom", message: "invalid failure", path: ["failureCode"] });
    if (
      v.outputs &&
      (new Set(v.outputs.map((o) => o.fileId)).size !== v.outputs.length ||
        new Set(v.outputs.map((o) => o.printAreaId + ":" + o.artworkId + ":" + o.templateId))
          .size !== v.outputs.length)
    )
      c.addIssue({ code: "custom", message: "duplicate outputs", path: ["outputs"] });
  });
export type ProductionCallback = z.infer<typeof callbackSchema>;
export type ProductionState = "queued" | ProductionCallback["status"];
export function validTransition(
  state: ProductionState,
  sequence: number,
  next: ProductionCallback,
) {
  if (next.sequence !== sequence + 1) return false;
  return (
    (state === "queued" && next.status === "accepted") ||
    (state === "accepted" && ["rendering", "failed"].includes(next.status)) ||
    (state === "rendering" && ["outputs_reported", "failed"].includes(next.status))
  );
}
export function signature(
  config: EventConfig,
  direction: EventDirection,
  path: EventPath,
  timestamp: number,
  nonce: string,
  raw: string,
) {
  const issuer = direction === "pod->mishop" ? config.podOrigin : config.hostOrigin;
  const audience = direction === "pod->mishop" ? config.hostOrigin : config.podOrigin;
  return createHmac("sha256", config.secret)
    .update(
      [
        "mishop-pod-event-v1",
        direction,
        issuer,
        audience,
        "POST",
        path,
        String(timestamp),
        nonce,
        digest(raw),
      ].join("\n"),
    )
    .digest("hex");
}
export function signedHeaders(
  config: EventConfig,
  direction: EventDirection,
  path: EventPath,
  raw: string,
  now = Math.floor(Date.now() / 1000),
  nonce = randomBytes(24).toString("hex"),
) {
  return {
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-pod-event-timestamp": String(now),
    "x-pod-event-nonce": nonce,
    "x-pod-event-signature": signature(config, direction, path, now, nonce, raw),
  };
}
export function verifySignature(
  config: EventConfig,
  direction: EventDirection,
  path: EventPath,
  headers: Headers,
  raw: string,
  now = Math.floor(Date.now() / 1000),
) {
  const ts = headers.get("x-pod-event-timestamp"),
    nonce = headers.get("x-pod-event-nonce"),
    signed = headers.get("x-pod-event-signature");
  if (
    !ts ||
    !/^\d{1,12}$/.test(ts) ||
    !nonce ||
    !/^[a-f0-9]{32,64}$/.test(nonce) ||
    !signed ||
    !/^[a-f0-9]{64}$/.test(signed)
  )
    return null;
  const timestamp = Number(ts);
  if (!Number.isSafeInteger(timestamp) || Math.abs(timestamp - now) > 60) return null;
  const expected = signature(config, direction, path, timestamp, nonce, raw);
  return timingSafeEqual(Buffer.from(signed), Buffer.from(expected)) ? { nonce, timestamp } : null;
}
