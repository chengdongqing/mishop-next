import { createConnection } from "node:net";
import { realtimePort } from "@/infrastructure/realtime";

export const runtime = "nodejs";

/** Check the configured local listener without asking Next to proxy a WebSocket
 * through a stopped service. An ordinary offline response is not an HTTP error. */
export async function GET() {
  const available = await new Promise<boolean>((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port: realtimePort() });
    const timer = setTimeout(() => finish(false), 1000);
    function finish(online: boolean) {
      clearTimeout(timer);
      socket.destroy();
      resolve(online);
    }
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
  return Response.json({ available }, { headers: { "Cache-Control": "no-store" } });
}
