import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { chinaLoginConfig, isChinaProvider } from "./china-oauth-config";

export type LinkProvider = "github" | "google" | "wechat" | "alipay";
export type LinkAction = "bind" | "unbind";
export type LinkIntent = {
  provider: LinkProvider;
  action: LinkAction;
  userId: number;
  sessionVersion: number;
  stateHash: string;
  cookieHash: string;
};
export function linkProvider(value: unknown): value is LinkProvider {
  return value === "github" || value === "google" || isChinaProvider(value);
}
export function linkConfigured(provider: LinkProvider) {
  if (isChinaProvider(provider)) return Boolean(chinaLoginConfig(provider));
  const prefix = provider === "github" ? "AUTH_GITHUB" : "AUTH_GOOGLE";
  return Boolean(process.env[prefix + "_ID"]?.trim() && process.env[prefix + "_SECRET"]?.trim());
}
export const linkCookie = "mishop-social-link";
const ttl = 20 * 60;
export const sessionRotationContext = new AsyncLocalStorage<{
  userId: number;
  previousVersion: number;
  nextVersion: number;
  sessionId: string | null;
}>();
export const linkContext = new AsyncLocalStorage<{ intent: LinkIntent; raw: string }>();
export function stateHash(state: string) {
  return createHash("sha256").update(state).digest("hex");
}
function key(hash: string) {
  return "auth:social-link:" + hash;
}
export async function reserveLink(intent: LinkIntent) {
  if (
    (await getRedis().set(key(intent.stateHash), JSON.stringify(intent), "EX", ttl, "NX")) !== "OK"
  ) {
    throw new Error("Unable to reserve OAuth link state");
  }
}
export async function readLink(hash: string) {
  const raw = await getRedis().get(key(hash));
  if (!raw) return null;
  if (raw === "used") return "used" as const;
  const intent = JSON.parse(raw) as LinkIntent;
  return { raw, intent };
}
export async function consumeLink(raw: string, intent: LinkIntent) {
  const result = await getRedis().eval(
    "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], 'used', 'KEEPTTL'); return 1 end return 0",
    1,
    key(intent.stateHash),
    raw,
  );
  return result === 1;
}
