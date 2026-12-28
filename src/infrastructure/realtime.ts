import { randomBytes } from "node:crypto";
import { authCacheNamespace } from "../modules/auth/session-cache-namespace";
import { getRedis } from "./redis";

export type RealtimeTopic = "storefront" | "overview" | "payment";
export type RealtimeSignal =
  | { topic: "storefront" | "overview" }
  | { topic: "payment" | "session"; userId: number };
export type RealtimeTicket = {
  origin: string;
  topics: RealtimeTopic[];
  userId?: number;
  epoch?: string;
};
export const REALTIME_PATH = "/socket.io";
export const REALTIME_LEASE_MS = 60_000;
const prefix = () => "mishop:realtime:v1:" + authCacheNamespace().slice(0, 32);
export const realtimeChannel = () => prefix() + ":signal";
export const realtimeTicketKey = (token: string) => prefix() + ":ticket:" + token;

export function realtimePort() {
  const value = Number(process.env.MISHOP_REALTIME_PORT ?? 3101);
  if (!Number.isSafeInteger(value) || value < 1024 || value > 65535)
    throw Error("Invalid realtime port");
  return value;
}
export function realtimeOrigins() {
  const configured = process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  if (configured) {
    const url = new URL(configured);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.protocol !== "https:" &&
      !(process.env.NODE_ENV !== "production" && local && url.protocol === "http:")
    )
      return [];
    return [url.origin];
  }
  if (process.env.NODE_ENV === "production") return [];
  const port = Number(process.env.PORT ?? 3000);
  return ["localhost", "127.0.0.1"].map((host) => `http://${host}:${port}`);
}
export function validRealtimeOrigin(
  origin: string | undefined | null,
  host: string | undefined | null,
  upstream = false,
) {
  if (!origin || !host || !realtimeOrigins().includes(origin)) return false;
  const allowedHost = new URL(origin).host;
  return host === allowedHost || (upstream && host === `127.0.0.1:${realtimePort()}`);
}
export function validUserId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
export function parseRealtimeSignal(raw: string): RealtimeSignal | null {
  try {
    const value = JSON.parse(raw);
    if (value.topic === "storefront" || value.topic === "overview")
      return Object.keys(value).length === 1 ? { topic: value.topic } : null;
    if (
      (value.topic === "payment" || value.topic === "session") &&
      validUserId(value.userId) &&
      Object.keys(value).length === 2
    )
      return { topic: value.topic, userId: value.userId };
  } catch {}
  return null;
}
export function realtimeRoom(signal: RealtimeSignal) {
  return signal.topic === "payment" || signal.topic === "session"
    ? `${signal.topic}:${signal.userId}`
    : signal.topic;
}

const epochKey = (id: number) => prefix() + ":epoch:" + id;
export const currentRealtimeEpoch = async (id: number) =>
  (await getRedis().get(epochKey(id))) ?? "0";
export async function revokeRealtimeIdentity(id: number) {
  if (process.env.NODE_ENV === "test" || !validUserId(id)) return;
  try {
    // Expire only after all possible outstanding tickets/leases have expired.
    await getRedis()
      .multi()
      .set(epochKey(id), randomBytes(16).toString("hex"), "EX", 180)
      .publish(realtimeChannel(), JSON.stringify({ topic: "session", userId: id }))
      .exec();
  } catch {
    /* short lease and authenticated reads still fail closed */
  }
}
export async function currentTicket(ticket: RealtimeTicket) {
  return !ticket.userId || ticket.epoch === (await currentRealtimeEpoch(ticket.userId));
}
export async function issueRealtimeTicket(ticket: RealtimeTicket) {
  const token = randomBytes(32).toString("base64url");
  await getRedis().set(realtimeTicketKey(token), JSON.stringify(ticket), "EX", 20, "NX");
  return token;
}
export async function consumeRealtimeTicket(token: unknown, origin: string) {
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) return null;
  // Atomic single-use ticket consumption. The browser never sees room IDs or identity.
  const raw = await getRedis().getdel(realtimeTicketKey(token));
  if (!raw) return null;
  try {
    const value: RealtimeTicket = JSON.parse(raw);
    if (
      value.origin !== origin ||
      !Array.isArray(value.topics) ||
      !value.topics.length ||
      value.topics.some((t) => !["storefront", "overview", "payment"].includes(t)) ||
      (value.topics.some((t) => t !== "storefront") && !validUserId(value.userId))
    )
      return null;
    if (!(await currentTicket(value))) return null;
    return value;
  } catch {
    return null;
  }
}

/** A signal is only a request to reread committed data. Never include data values,
 * order references, amounts, identities, or status in the browser event. */
export async function publishRealtime(signal: RealtimeSignal) {
  if (process.env.NODE_ENV === "test") return;
  if (!parseRealtimeSignal(JSON.stringify(signal))) return;
  try {
    await getRedis().publish(realtimeChannel(), JSON.stringify(signal));
  } catch {
    /* polling remains the authoritative fallback; don't fail a committed mutation */
  }
}
