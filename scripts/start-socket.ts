import { createServer } from "node:http";
import { Server } from "socket.io";
import { createSubscriber, closeRedis } from "../src/infrastructure/redis";
import {
  consumeRealtimeTicket,
  currentTicket,
  parseRealtimeSignal,
  realtimeChannel,
  realtimePort,
  realtimeRoom,
  validRealtimeOrigin,
  REALTIME_LEASE_MS,
} from "../src/infrastructure/realtime";
import { loadEnvironment, onShutdown } from "./runtime";

loadEnvironment();
const http = createServer();
const io = new Server(http, {
  transports: ["websocket"],
  path: "/socket.io",
  addTrailingSlash: false,
  maxHttpBufferSize: 1024,
  allowRequest: (request, callback) =>
    callback(null, validRealtimeOrigin(request.headers.origin, request.headers.host, true)),
  serveClient: false,
});
io.use(async (socket, next) => {
  const origin = socket.handshake.headers.origin;
  try {
    const ticket = origin && (await consumeRealtimeTicket(socket.handshake.auth.ticket, origin));
    if (!ticket) return next(Error("Unauthorized"));
    socket.data.ticket = ticket;
    next();
  } catch {
    next(Error("Unavailable"));
  }
});
io.on("connection", (socket) => {
  const ticket = socket.data.ticket as Awaited<ReturnType<typeof consumeRealtimeTicket>>;
  if (!ticket) {
    socket.disconnect(true);
    return;
  }
  if (ticket.userId) void socket.join(`session:${ticket.userId}`);
  for (const topic of ticket.topics) {
    const room = topic === "payment" ? `payment:${ticket.userId}` : topic;
    void socket.join(room);
  }
  // Recheck after room membership so a concurrent revocation cannot slip between consume and join.
  void currentTicket(ticket)
    .then((ok) => {
      if (!ok) socket.disconnect(true);
    })
    .catch(() => socket.disconnect(true));
  // Force periodic fresh session/permission authorization; no client room-join handler.
  const expiry = setTimeout(() => socket.disconnect(true), REALTIME_LEASE_MS);
  socket.on("disconnect", () => clearTimeout(expiry));
});
const subscriber = createSubscriber();
const channel = realtimeChannel();
subscriber.on("message", (name, raw) => {
  if (name !== channel) return;
  const signal = parseRealtimeSignal(raw);
  if (signal?.topic === "session") io.in(realtimeRoom(signal)).disconnectSockets(true);
  else if (signal) io.to(realtimeRoom(signal)).emit("invalidate", signal.topic);
});
void subscriber.subscribe(channel).catch(() => {
  console.warn("Realtime subscription unavailable; clients will poll.");
});
http.listen(realtimePort(), "127.0.0.1", () => console.log("Realtime Socket.IO on loopback"));
onShutdown(async () => {
  await new Promise<void>((resolve) => io.close(() => resolve()));
  subscriber.disconnect();
  closeRedis();
});
