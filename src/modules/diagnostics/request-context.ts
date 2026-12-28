import { AsyncLocalStorage } from "node:async_hooks";
export type DiagnosticRequest = {
  requestId: string;
  ip?: string;
  timezone: string;
  route: string;
  method: string;
  auth?: "anonymous" | "authenticated";
  userId?: number;
  clientTimezone?: string;
  finished?: boolean;
};
const state = globalThis as typeof globalThis & {
  mishopDiagnosticRequest?: AsyncLocalStorage<DiagnosticRequest | undefined>;
};
export const diagnosticContext = (state.mishopDiagnosticRequest ??= new AsyncLocalStorage<
  DiagnosticRequest | undefined
>());
/** Call only on an existing verified auth result. Never read cookie/header claims here. */
export function recordDiagnosticPrincipal(id: number | null | undefined) {
  const context = diagnosticContext.getStore();
  if (!context || context.finished) return;
  if (Number.isSafeInteger(id) && id! > 0) {
    context.auth = "authenticated";
    context.userId = id!;
  } else if (context.auth !== "authenticated") context.auth = "anonymous";
}
