import type { ReactNode } from "react";
import { forbidden } from "next/navigation";
import { customizationPermission } from "@pod/server/auth";
export default async function RequireCustomizationEditor({ children }: { children: ReactNode }) {
  if ((await customizationPermission()) !== "editor") forbidden();
  return children;
}
