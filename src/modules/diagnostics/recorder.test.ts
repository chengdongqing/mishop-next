vi.mock("@/infrastructure/config", () => ({
  databaseUrl: () => "mysql://synthetic:unused@127.0.0.1:3306/diagnostics_test",
}));
import { createServer } from "node:http";
import { channel } from "node:diagnostics_channel";
import { describe, expect, it, vi } from "vite-plus/test";
import { observeHttp, captureRuntime, diagnosticsKey } from "./recorder";
import { recordDiagnosticPrincipal, diagnosticContext } from "./request-context";
import type { LogEvent } from "./contract";
const { redis, tx } = vi.hoisted(() => {
  const tx = {
    zadd: vi.fn(),
    zremrangebyscore: vi.fn(),
    zremrangebyrank: vi.fn(),
    expire: vi.fn(),
    exec: vi.fn(async () => []),
  };
  return { tx, redis: { multi: vi.fn(() => tx) } };
});
vi.mock("@/infrastructure/redis", () => ({ getRedis: () => redis }));
describe("Node diagnostic capture", () => {
  it("namespaces log records by logical deployment, excluding credentials", () => {
    expect(diagnosticsKey("mysql://x:secret@127.0.0.1/db1")).toBe(
      diagnosticsKey("mysql://y:another@127.0.0.1/db1"),
    );
    expect(diagnosticsKey("mysql://x:secret@127.0.0.1/db1")).not.toBe(
      diagnosticsKey("mysql://x:secret@127.0.0.1/db2"),
    );
  });
  it("reads actual final status, duration and document navigation from HTTP server lifecycle", async () => {
    const events: LogEvent[] = [];
    const listener = (payload: unknown) => {
      const data = payload as {
        request: Parameters<typeof observeHttp>[0];
        response: Parameters<typeof observeHttp>[1];
      };
      observeHttp(data.request, data.response, (event) => events.push(event));
    };
    const bus = channel("http.server.request.start");
    bus.subscribe(listener);
    const server = createServer((req, res) => {
      if (req.url?.startsWith("/products")) {
        setTimeout(() => {
          recordDiagnosticPrincipal(42);
          res.writeHead(200);
          res.end("fixture");
        }, 25);
      } else {
        recordDiagnosticPrincipal(null);
        res.writeHead(503);
        res.end("fixture");
      }
    });
    try {
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      if (typeof address !== "object" || !address) throw Error("fixture failed");
      const base = "http://127.0.0.1:" + address.port;
      await Promise.all([
        fetch(base + "/products/demo-id?token=sensitive", {
          headers: { accept: "text/html", "x-forwarded-for": "1.2.3.4" },
        }),
        fetch(base + "/api/v1/orders/xyz?key=sensitive"),
      ]);
      await fetch(base + "/admin/logs");
      expect(events).toHaveLength(2);
      const page = events.find((event) => event.kind === "visit")!;
      const api = events.find((event) => event.kind === "request")!;
      expect(page).toMatchObject({
        route: "/products/…",
        kind: "visit",
        status: 200,
        level: "info",
        auth: "authenticated",
        userId: 42,
        ip: "127.0.0.1",
        timezone: expect.any(String),
      });
      expect(api).toMatchObject({
        route: "/api/v1/orders/…",
        kind: "request",
        status: 503,
        level: "error",
        auth: "anonymous",
        ip: "127.0.0.1",
      });
      expect(api.userId).toBeUndefined();
      expect(page.requestId).not.toBe(api.requestId);
      expect(JSON.stringify(events)).not.toContain("1.2.3.4");
      expect(events.every((e) => typeof e.durationMs === "number" && e.durationMs >= 0)).toBe(true);
      expect(JSON.stringify(events)).not.toMatch(/sensitive|demo-id|xyz/);
    } finally {
      bus.unsubscribe(listener);
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it("only queues safe error classification, batches and bounds Redis retention", async () => {
    vi.useFakeTimers();
    try {
      diagnosticContext.run(
        {
          requestId: "12345678-abcd-4321-abcd-123456789012",
          route: "/api/v1/orders/…",
          method: "POST",
          ip: "127.0.0.1",
          timezone: "UTC",
          auth: "authenticated",
          userId: 42,
        },
        () =>
          captureRuntime(
            Object.assign(new TypeError("SECRET"), {
              code: "ECONNRESET",
              stack: `TypeError: SECRET\n    at trace (${process.cwd()}/src/modules/diagnostics/recorder.ts:197:14)\n    at fake (${process.cwd()}/src/modules/diagnostics/nonexistent.ts:1:2)`,
            }),
            { path: "/api/v1/orders/private?token=SECRET", method: "POST" },
            { routeType: "route" },
          ),
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect(redis.multi).toHaveBeenCalledOnce();
      const payload = tx.zadd.mock.calls[0] as unknown[];
      const serialized = String(payload[2]);
      expect(serialized).not.toMatch(/SECRET|private|nonexistent/);
      expect(JSON.parse(serialized).detail.frames).toEqual([
        "src/modules/diagnostics/recorder.ts:197:14",
      ]);
      expect(JSON.parse(serialized)).toMatchObject({
        error: "TypeError",
        route: "/api/v1/orders/…",
        stage: "route",
        kind: "runtime",
        errorCode: "ECONNRESET",
        userId: 42,
        requestId: "12345678-abcd-4321-abcd-123456789012",
      });
      expect(tx.zremrangebyrank).toHaveBeenCalledWith(expect.any(String), 0, -4097);
      expect(tx.expire).toHaveBeenCalledWith(expect.any(String), 86400);
    } finally {
      vi.useRealTimers();
    }
  });
});
