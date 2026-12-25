"use client";
import { createContext, useContext, type ReactNode } from "react";
export type AdminSession = {
  authenticated: boolean;
  configured: boolean;
  scope?: "admin" | "design" | "anonymous";
  backToMiShop?: string;
  readOnly?: boolean;
};
const Context = createContext<AdminSession | null>(null);
export function AdminSessionProvider({
  session,
  children,
}: {
  session: AdminSession;
  children: ReactNode;
}) {
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
export function useAdminSession() {
  return useContext(Context);
}
