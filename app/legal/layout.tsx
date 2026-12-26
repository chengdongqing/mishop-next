import type { ReactNode } from "react";
import type { Viewport } from "next";
import "./legal.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <main data-legal-layout>{children}</main>;
}
