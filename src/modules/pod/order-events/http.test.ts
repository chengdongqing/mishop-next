import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { claimRequest, callbackRequest } from "./http";
import { applyProductionCallback, claimPodEvent } from "./repository";
import {
  claimPath,
  callbackPath,
  signedHeaders,
  verifySignature,
  type EventConfig,
} from "./protocol";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn(() => ({})) }));
vi.mock("./repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./repository")>()),
  claimPodEvent: vi.fn(async () => null),
  applyProductionCallback: vi.fn(async () => ({ duplicate: false })),
}));
const config: EventConfig = {
  hostOrigin: "http://127.0.0.1:3100",
  podOrigin: "http://127.0.0.1:3000",
  secret: "synthetic-event-secret-1234567890123456",
};
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("MISHOP_POD_ORDER_EVENTS_ENABLED", "true");
  vi.stubEnv("MISHOP_POD_ORDER_EVENTS_SCHEMA_READY", "true");
  vi.stubEnv("MISHOP_POD_EVENT_HOST_ORIGIN", config.hostOrigin);
  vi.stubEnv("MISHOP_POD_EVENT_POD_ORIGIN", config.podOrigin);
  vi.stubEnv("MISHOP_POD_EVENT_SECRET", config.secret);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());
it("default disabled/malformed/forged request performs no DB call", async () => {
  vi.stubEnv("MISHOP_POD_ORDER_EVENTS_ENABLED", "false");
  expect(
    (await claimRequest(new Request(config.hostOrigin + claimPath, { method: "POST", body: "{}" })))
      .status,
  ).toBe(404);
  vi.stubEnv("MISHOP_POD_ORDER_EVENTS_ENABLED", "true");
  expect(
    (
      await claimRequest(
        new Request(config.hostOrigin + claimPath, {
          method: "POST",
          body: '{"v":1}',
          headers: { "content-type": "application/json" },
        }),
      )
    ).status,
  ).toBe(401);
  const raw = '{"v":1}';
  expect(
    (
      await claimRequest(
        new Request(config.hostOrigin + claimPath + "?token=1", {
          method: "POST",
          body: raw,
          headers: signedHeaders(config, "pod->mishop", claimPath, raw),
        }),
      )
    ).status,
  ).toBe(403);
  expect(claimPodEvent).not.toHaveBeenCalled();
});
it("claim and status callback return signed responses bound to respective API", async () => {
  const claim = '{"v":1}';
  const res = await claimRequest(
    new Request(config.hostOrigin + claimPath, {
      method: "POST",
      body: claim,
      headers: signedHeaders(config, "pod->mishop", claimPath, claim),
    }),
  );
  expect(res.status).toBe(200);
  const raw = await res.text();
  expect(JSON.parse(raw)).toEqual({ v: 1, event: null });
  expect(verifySignature(config, "mishop->pod", claimPath, res.headers, raw)).toBeTruthy();
  expect(claimPodEvent).toHaveBeenCalledOnce();
  const data = {
    v: 1,
    eventId: "e002820d-4358-41e4-b38b-392bb93d4462",
    customizationId: "a".repeat(48),
    designRevision: "b".repeat(64),
    selectionDigest: "c".repeat(64),
    snapshotDigest: "d".repeat(64),
    sequence: 1,
    status: "accepted",
  };
  const body = JSON.stringify(data);
  const response = await callbackRequest(
    new Request(config.hostOrigin + callbackPath, {
      method: "POST",
      body,
      headers: signedHeaders(config, "pod->mishop", callbackPath, body),
    }),
  );
  expect(response.status).toBe(200);
  const output = await response.text();
  expect(JSON.parse(output)).toEqual({ v: 1, accepted: true, duplicate: false });
  expect(
    verifySignature(config, "mishop->pod", callbackPath, response.headers, output),
  ).toBeTruthy();
  expect(applyProductionCallback).toHaveBeenCalledOnce();
});
