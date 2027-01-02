import { createServer } from "node:net";
import { expect, it, vi } from "vite-plus/test";
import { GET } from "./route";

it("returns ordinary HTTP 200 with online/offline status for the configured local port", async () => {
  const server = createServer((socket) => socket.end());
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No local server");
  vi.stubEnv("MISHOP_REALTIME_PORT", String(address.port));
  try {
    const online = await GET();
    expect(online.status).toBe(200);
    expect(online.headers.get("cache-control")).toBe("no-store");
    expect(await online.json()).toEqual({ available: true });
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    const offline = await GET();
    expect(offline.status).toBe(200);
    expect(await offline.json()).toEqual({ available: false });
  } finally {
    if (server.listening) server.close();
    vi.unstubAllEnvs();
  }
});
