import { AsyncLocalStorage } from "node:async_hooks";
export const logoutState = new AsyncLocalStorage<{ failed: boolean }>();
