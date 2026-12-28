import "server-only";
import { randomBytes } from "node:crypto";
import type { DeviceInfo } from "@/modules/auth/device-info";
import type { MobilePrincipal } from "./context";
import {
  validChallenge,
  hashProof,
  reserveChallenge,
  inspectChallenge,
  approveChallenge,
  exchangeChallenge,
} from "./challenge-state";

export { validChallenge };
export const qrLifetimeSeconds = 120;
export async function createQrChallenge(device: DeviceInfo, origin: string) {
  const secret = randomBytes(32).toString("hex");
  return {
    ...(await reserveChallenge("qr", hashProof(secret), device, origin, qrLifetimeSeconds)),
    secret,
  };
}
export function inspectQrChallenge(id: string, secret?: string, browser = false) {
  return inspectChallenge(
    "qr",
    id,
    validChallenge(secret) ? hashProof(secret) : undefined,
    browser,
  );
}
export function approveQrChallenge(id: string, code: string, principal: MobilePrincipal) {
  return approveChallenge("qr", id, code, principal);
}
export async function consumeQrChallenge(id: string, secret: string | undefined) {
  const outcome = await exchangeChallenge(
    "qr",
    id,
    validChallenge(secret) ? hashProof(secret) : undefined,
  );
  return outcome?.status === "approved" ? outcome.principal : null;
}
