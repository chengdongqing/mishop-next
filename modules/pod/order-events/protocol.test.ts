import { expect, it } from "vite-plus/test";
import {
  eventConfig,
  actualEventHost,
  claimPath,
  callbackPath,
  signedHeaders,
  verifySignature,
  callbackSchema,
  validTransition,
  eventSchema,
  digest,
} from "./protocol";
import { buildPaidEvent } from "./repository";
import { snapshotIdentity } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
const env = {
  NODE_ENV: "development",
  MISHOP_POD_ORDER_EVENTS_ENABLED: "true",
  MISHOP_POD_ORDER_EVENTS_SCHEMA_READY: "true",
  MISHOP_POD_EVENT_HOST_ORIGIN: "http://127.0.0.1:3100",
  MISHOP_POD_EVENT_POD_ORIGIN: "http://127.0.0.1:3000",
  MISHOP_POD_EVENT_SECRET: "fixture-event-secret-aaaaaaaaaaaaaaaaaa",
};
const config = eventConfig(env)!;
const now = 1700000000,
  nonce = "a".repeat(48),
  raw = JSON.stringify({ v: 1 });
it("event transport is opt-in, development loopback-only, separate secret", () => {
  expect(config).toBeTruthy();
  for (const patch of [
    { NODE_ENV: "production" },
    { VERCEL: "1" },
    { MISHOP_POD_ORDER_EVENTS_SCHEMA_READY: "false" },
    { MISHOP_POD_EVENT_HOST_ORIGIN: "https://example.org" },
    { MISHOP_POD_EVENT_POD_ORIGIN: "http://localhost:3000" },
    { MISHOP_POD_SSO_SECRET: env.MISHOP_POD_EVENT_SECRET },
  ])
    expect(eventConfig({ ...env, ...patch })).toBeNull();
  expect(
    actualEventHost(
      new Request(config.hostOrigin + claimPath, { method: "POST" }),
      config,
      claimPath,
    ),
  ).toBe(true);
  expect(
    actualEventHost(
      new Request(config.hostOrigin + claimPath + "?secret=1", { method: "POST" }),
      config,
      claimPath,
    ),
  ).toBe(false);
});
it("HMAC signs exact issuer/audience/direction/path/time/nonce/body; no tampering", () => {
  const headers = new Headers(signedHeaders(config, "pod->mishop", claimPath, raw, now, nonce));
  expect(verifySignature(config, "pod->mishop", claimPath, headers, raw, now)).toEqual({
    nonce,
    timestamp: now,
  });
  expect(verifySignature(config, "mishop->pod", claimPath, headers, raw, now)).toBeNull();
  expect(verifySignature(config, "pod->mishop", callbackPath, headers, raw, now)).toBeNull();
  expect(verifySignature(config, "pod->mishop", claimPath, headers, raw + " ", now)).toBeNull();
  expect(verifySignature(config, "pod->mishop", claimPath, headers, raw, now + 61)).toBeNull();
});
const reference = {
  kind: "native-buyer-reference",
  status: "validated-preview",
  checkoutAllowed: false,
  customizationId: "a".repeat(48),
  selectionDigest: "b".repeat(64),
  snapshotDigest: "c".repeat(64),
  hostProductId: 2,
  hostSkuId: 3,
};
const snapshot: CustomizationSnapshot = {
  version: 1,
  campaignId: 4,
  podProductId: 5,
  designRevision: "d".repeat(64),
  selections: { name: "private fixture" },
  display: [{ label: "Name", value: "private fixture" }],
  production: reference,
};
const line = {
  id: 8,
  productId: 2,
  skuId: 3,
  quantity: 2,
  lineKey: digest(snapshotIdentity(snapshot)),
  customization: snapshot,
};
const event = buildPaidEvent(1, line, new Date(now * 1000).toISOString())!;
it("event uses immutable native reference and no raw answers, buyer PII, URLs or price", () => {
  expect(eventSchema.parse(event)).toMatchObject({
    customizationId: reference.customizationId,
    quantity: 2,
    orderItemId: 8,
    hostSkuId: 3,
  });
  expect(JSON.stringify(event)).not.toContain("private fixture");
  expect(
    buildPaidEvent(1, { ...line, lineKey: "", customization: null }, event.occurredAt),
  ).toBeNull();
  expect(() => buildPaidEvent(1, { ...line, lineKey: "" }, event.occurredAt)).toThrow();
  expect(() => buildPaidEvent(1, { ...line, skuId: 999 }, event.occurredAt)).toThrow();
  expect(() => buildPaidEvent(1, { ...line, lineKey: "e".repeat(64) }, event.occurredAt)).toThrow();
});
const base = {
  v: 1,
  eventId: event.eventId,
  customizationId: event.customizationId,
  selectionDigest: event.selectionDigest,
  snapshotDigest: event.snapshotDigest,
  designRevision: event.designRevision,
};
const accepted = callbackSchema.parse({ ...base, sequence: 1, status: "accepted" });
const rendering = callbackSchema.parse({ ...base, sequence: 2, status: "rendering" });
const output = {
  fileId: "e".repeat(48),
  sha256: "f".repeat(64),
  mime: "image/png",
  bytes: 100,
  widthPx: 100,
  heightPx: 100,
  dpi: 300,
  artworkId: 1,
  templateId: 1,
  printAreaId: 1,
};
const ready = callbackSchema.parse({
  ...base,
  sequence: 3,
  status: "outputs_reported",
  outputs: [output],
});
it("production status sequence is monotone and file reports are opaque, bounded, terminal", () => {
  expect(validTransition("queued", 0, accepted)).toBe(true);
  expect(validTransition("queued", 0, ready)).toBe(false);
  expect(validTransition("accepted", 1, rendering)).toBe(true);
  expect(validTransition("rendering", 2, ready)).toBe(true);
  expect(validTransition("outputs_reported", 3, { ...rendering, sequence: 4 })).toBe(false);
  expect(
    callbackSchema.safeParse({ ...base, sequence: 3, status: "outputs_reported" }).success,
  ).toBe(false);
  expect(
    callbackSchema.safeParse({
      ...base,
      sequence: 3,
      status: "outputs_reported",
      outputs: [{ ...output, url: "https://evil.test/file" }],
    }).success,
  ).toBe(false);
  expect(
    callbackSchema.safeParse({
      ...base,
      sequence: 3,
      status: "outputs_reported",
      outputs: [output, output],
    }).success,
  ).toBe(false);
  expect(
    callbackSchema.safeParse({
      ...base,
      sequence: 2,
      status: "failed",
      failureCode: "asset_missing",
    }).success,
  ).toBe(true);
});
