import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { DeviceInfo } from "@/modules/auth/device-info";
import type { LoginAuditMetadata } from "@/modules/auth/login-audit-context";

type QrSignInGrant = {
  id: string;
  sessionVersion: number;
  sourceSessionId: string;
  sessionDevice: DeviceInfo;
  sessionLoginMetadata: LoginAuditMetadata;
  used: boolean;
};

/** Never established from Credentials input. Only the cookie-bound, atomically
 * consumed QR-login API can set this short-lived in-process grant. */
export const qrSignInGrant = new AsyncLocalStorage<QrSignInGrant>();
