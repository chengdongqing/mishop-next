import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const claimPath = "/api/plugins/pod/order-events/claim" as const;
export const callbackPath = "/api/plugins/pod/order-events/callback" as const;
export type EventPath = typeof claimPath | typeof callbackPath;
export type EventDirection = "pod->mishop" | "mishop->pod";
export interface EventConfig {
  hostOrigin: string;
  podOrigin: string;
  secret: string;
}
export const HEX64 = /^[a-f0-9]{64}$/;
export const OPAQUE = /^[a-f0-9]{48}$/;
export const EVENT_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export type Data = Record<string, unknown>;
export interface OrderPaidEvent {
  v: 1;
  eventId: string;
  type: "order.paid";
  occurredAt: string;
  orderId: number;
  orderItemId: number;
  hostProductId: number;
  hostSkuId: number;
  quantity: number;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  customizationId: string;
  selectionDigest: string;
  snapshotDigest: string;
}
export interface PrintOutput {
  fileId: string;
  sha256: string;
  mime: "image/png";
  bytes: number;
  widthPx: number;
  heightPx: number;
  dpi: number;
  artworkId: number;
  templateId: number;
  printAreaId: number;
}
export type FailureCode =
  | "unsupported_design"
  | "asset_missing"
  | "renderer_error"
  | "validation_failed"
  | "internal";
export type ProductionStatus = "accepted" | "rendering" | "outputs_reported" | "failed";
export interface ProductionCallback {
  v: 1;
  eventId: string;
  customizationId: string;
  designRevision: string;
  selectionDigest: string;
  snapshotDigest: string;
  sequence: number;
  status: ProductionStatus;
  outputs?: PrintOutput[];
  failureCode?: FailureCode;
}
export function record(raw: unknown): Data {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("invalid object");
  return raw as Data;
}
export function exactKeys(raw: Data, keys: string[]) {
  if (Object.keys(raw).sort().join(",") !== [...keys].sort().join(","))
    throw Error("unexpected fields");
}
export const positiveId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
export const digest = (body: string | Uint8Array) =>
  createHash("sha256").update(body).digest("hex");
export function parsePaidEvent(raw: unknown): OrderPaidEvent {
  const p = record(raw);
  exactKeys(p, [
    "v",
    "eventId",
    "type",
    "occurredAt",
    "orderId",
    "orderItemId",
    "hostProductId",
    "hostSkuId",
    "quantity",
    "campaignId",
    "podProductId",
    "designRevision",
    "customizationId",
    "selectionDigest",
    "snapshotDigest",
  ]);
  if (
    p.v !== 1 ||
    p.type !== "order.paid" ||
    typeof p.eventId !== "string" ||
    !EVENT_ID.test(p.eventId) ||
    typeof p.occurredAt !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(p.occurredAt) ||
    !Number.isFinite(Date.parse(p.occurredAt)) ||
    ![
      "orderId",
      "orderItemId",
      "hostProductId",
      "hostSkuId",
      "quantity",
      "campaignId",
      "podProductId",
    ].every((k) => positiveId(p[k])) ||
    !["designRevision", "selectionDigest", "snapshotDigest"].every(
      (k) => typeof p[k] === "string" && HEX64.test(p[k] as string),
    ) ||
    typeof p.customizationId !== "string" ||
    !OPAQUE.test(p.customizationId)
  )
    throw Error("invalid paid event");
  return p as unknown as OrderPaidEvent;
}
export function callback(
  event: OrderPaidEvent,
  sequence: number,
  status: ProductionStatus,
  fields: { outputs?: PrintOutput[]; failureCode?: FailureCode } = {},
): ProductionCallback {
  return {
    v: 1,
    eventId: event.eventId,
    customizationId: event.customizationId,
    designRevision: event.designRevision,
    selectionDigest: event.selectionDigest,
    snapshotDigest: event.snapshotDigest,
    sequence,
    status,
    ...fields,
  };
}
/** Exact independent wire contract with MiShop order-events; no credentials in body. */
export function signature(
  config: EventConfig,
  direction: EventDirection,
  path: EventPath,
  timestamp: number,
  nonce: string,
  raw: string,
) {
  const issuer = direction === "pod->mishop" ? config.podOrigin : config.hostOrigin,
    audience = direction === "pod->mishop" ? config.hostOrigin : config.podOrigin;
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
    sig = headers.get("x-pod-event-signature");
  if (
    !ts ||
    !/^\d{1,12}$/.test(ts) ||
    !nonce ||
    !/^[a-f0-9]{32,64}$/.test(nonce) ||
    !sig ||
    !HEX64.test(sig) ||
    Math.abs(Number(ts) - now) > 60
  )
    return null;
  const expected = signature(config, direction, path, Number(ts), nonce, raw);
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ? { nonce, timestamp: Number(ts) }
    : null;
}
