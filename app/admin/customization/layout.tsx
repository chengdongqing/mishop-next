import { forbidden, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { customizationPermission } from "@pod/server/auth";
import NativeCustomizationProvider from "./provider";
import "@pod/styles/native-admin.css";

export default async function CustomizationLayout({ children }: { children: ReactNode }) {
  const permission = await customizationPermission();
  if (permission === "anonymous") redirect("/auth/signin?callback=/admin/customization/artworks");
  if (permission === "forbidden") forbidden();
  return (
    <NativeCustomizationProvider canEdit={permission === "editor"}>
      {children}
    </NativeCustomizationProvider>
  );
}
