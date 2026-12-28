import DynamicRootDocument, { rootMetadata } from "@/components/layout/dynamic-root-document";
import type { ReactNode } from "react";
import type { Viewport } from "next";
import "./legal.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

function LegalLayout({ children }: { children: ReactNode }) {
  return <main data-legal-layout>{children}</main>;
}

export const metadata = rootMetadata;
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <DynamicRootDocument storefront>
      <LegalLayout>{children}</LegalLayout>
    </DynamicRootDocument>
  );
}
