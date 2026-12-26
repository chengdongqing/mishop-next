import "@/app/legal/legal.css";
import type { Viewport } from "next";
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <main data-legal-layout>{children}</main>;
}
