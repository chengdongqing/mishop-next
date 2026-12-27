import type { Viewport } from "next";
import type { PropsWithChildren } from "react";
import "./responsive.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function ResetPasswordLayout({ children }: PropsWithChildren) {
  return (
    <div data-reset-layout className="min-h-dvh w-full">
      {children}
    </div>
  );
}
