import { describe, expect, it } from "vite-plus/test";
import {
  safeRoute,
  safeError,
  parseLogEvent,
  summarizeLogs,
  normalizeLogFilter,
  maxEvents,
  type LogEvent,
} from "./contract";
const make = (overrides: Partial<LogEvent> = {}): LogEvent => ({
  id: "12345678-abcd-4321-abcd-123456789012",
  at: 100_000_000,
  kind: "request",
  level: "info",
  route: "/api/v1/orders/…",
  method: "GET",
  status: 200,
  durationMs: 30,
  ...overrides,
});
describe("diagnostic contract", () => {
  it("redacts route identifiers, credentials and query data; excludes diagnostic polling", () => {
    expect(safeRoute("/api/v1/orders/secret?token=abc")).toBe("/api/v1/orders/…");
    expect(safeRoute("/zh-CN/products/private-slug?email=test")).toBe("/products/…");
    expect(safeRoute("/not-a-route/secret")).toBe("/other");
    expect(safeRoute("/admin/logs?secret=abc")).toBeNull();
    expect(safeRoute("/admin/customization/artworks/private-id")).toBe(
      "/admin/customization/artworks/…",
    );
    expect(
      parseLogEvent(
        JSON.stringify({
          ...make(),
          auth: "authenticated",
          userId: 10,
          ip: "127.0.0.1",
          timezone: "Asia/Shanghai",
          errorCode: "ECONNRESET",
        }),
      ),
    ).toMatchObject({
      userId: 10,
      ip: "127.0.0.1",
      timezone: "Asia/Shanghai",
      errorCode: "ECONNRESET",
    });
    expect(safeRoute("/_next/static/chunk.js")).toBeNull();
    expect(safeError(new TypeError("secret"))).toBe("TypeError");
    const malicious = Object.assign(make(), {
      body: "secret",
      cookie: "secret",
      error: "secret",
      fingerprint: "secret",
    });
    const parsed = parseLogEvent(JSON.stringify(malicious));
    expect(parsed).toEqual(make());
    expect(
      parseLogEvent(JSON.stringify({ ...make(), route: "/api/v1/orders/my-private-id" })),
    ).toBeNull();
  });
  it("counts full time windows, separates HTTP and runtime, limits and paginates", () => {
    const now = 100_000_000;
    const events = [
      make({ at: now - 3_599_999, kind: "visit" }),
      make({ status: 404, level: "warning" }),
      make({ kind: "runtime", level: "error", status: undefined, durationMs: undefined }),
    ];
    const summary = summarizeLogs(events, { hours: 1 }, now);
    expect(summary.requests).toBe(2);
    expect(summary.visits).toBe(1);
    expect(summary.failures).toBe(1);
    expect(summary.runtimes).toBe(1);
    expect(summary.buckets.reduce((n, b) => n + b.visits, 0)).toBe(1);
    expect(summary.buckets.reduce((n, b) => n + b.failures, 0)).toBe(2);
    expect(summarizeLogs(events, { status: "4xx" }, now).events).toHaveLength(1);
    expect(
      summarizeLogs(
        Array.from({ length: maxEvents }, () => make()),
        { page: 3000 },
        now,
      ).events.length,
    ).toBeLessThanOrEqual(30);
    expect(normalizeLogFilter({ hours: NaN as 1, page: NaN, status: "bad" as "all" })).toEqual({
      hours: 24,
      page: 1,
      kind: "all",
      level: "all",
      status: "all",
    });
  });
});

it("counts grouped realtime failures without treating them as HTTP requests", () => {
  const event = make({
    kind: "runtime",
    level: "error",
    route: "/socket.io",
    method: "OTHER",
    status: undefined,
    durationMs: undefined,
    errorCode: "ECONNREFUSED",
    occurrences: 8,
    firstAt: 99_999_000,
  });
  const parsed = parseLogEvent(JSON.stringify(event));
  expect(parsed).toMatchObject({ route: "/socket.io", occurrences: 8, firstAt: 99_999_000 });
  const summary = summarizeLogs([parsed!], { hours: 1 }, 100_000_000);
  expect(summary.runtimes).toBe(8);
  expect(summary.requests).toBe(0);
  expect(summary.buckets.reduce((n, b) => n + b.failures, 0)).toBe(8);
});
