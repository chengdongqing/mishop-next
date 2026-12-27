import { isAbsolute } from "node:path";
import type { EventConfig } from "./protocol.ts";
export interface ProductionConfig extends EventConfig {
  jobRoot: string;
  profileRoot: string;
  artifactRoot: string;
  buyerRoot: string;
  receiptPublicKeyFile: string;
  renderSecret: string;
}
function loopback(raw: string | undefined) {
  try {
    const u = new URL(raw ?? "");
    return u.origin === raw &&
      u.port &&
      ["http:", "https:"].includes(u.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)
      ? u
      : null;
  } catch {
    return null;
  }
}
export function readProductionConfig(
  env: Record<string, string | undefined> = process.env,
): ProductionConfig | null {
  if (env.NODE_ENV !== "development" || env.VERCEL || env.POD_PRODUCTION_ENABLED !== "true")
    return null;
  const host = loopback(env.POD_PRODUCTION_HOST_ORIGIN),
    pod = loopback(env.POD_PRODUCTION_POD_ORIGIN),
    secret = env.POD_PRODUCTION_EVENT_SECRET,
    renderSecret = env.POD_PRODUCTION_RENDER_SECRET;
  const paths = [
    env.POD_PRODUCTION_JOB_DIR,
    env.POD_PRODUCTION_PROFILE_DIR,
    env.POD_RUNTIME_ARTIFACT_DIR,
    env.POD_BUYER_STORAGE_DIR,
    env.POD_PRODUCTION_RECEIPT_PUBLIC_KEY_FILE,
  ];
  if (
    !host ||
    !pod ||
    host.hostname !== pod.hostname ||
    host.protocol !== pod.protocol ||
    host.origin === pod.origin ||
    !secret ||
    !/^[A-Za-z0-9_-]{32,512}$/.test(secret) ||
    !renderSecret ||
    !/^[A-Za-z0-9_-]{32,512}$/.test(renderSecret) ||
    secret === renderSecret ||
    [env.POD_MISHOP_SSO_SECRET, env.POD_SESSION_SECRET, env.POD_ADMIN_PASSWORD].some(
      (x) => x === secret || x === renderSecret,
    ) ||
    paths.some((p) => !p || !isAbsolute(p))
  )
    return null;
  return {
    hostOrigin: host.origin,
    podOrigin: pod.origin,
    secret,
    renderSecret,
    jobRoot: paths[0]!,
    profileRoot: paths[1]!,
    artifactRoot: paths[2]!,
    buyerRoot: paths[3]!,
    receiptPublicKeyFile: paths[4]!,
  };
}
