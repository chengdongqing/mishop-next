import type { ReactNode } from "react";
import "@/app/globals.css";

// Print-only document: no storefront/auth, theme, locale or admin client
// providers. The renderer receives one verified plan and embedded assets.
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>{children}</body>
    </html>
  );
}
