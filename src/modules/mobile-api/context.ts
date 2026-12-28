import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export interface MobilePrincipal {
  userId: number;
  version: number;
  sessionId: string;
}

/** Established only after verified bearer authentication in an API handler. */
export const mobilePrincipal = new AsyncLocalStorage<MobilePrincipal>();
