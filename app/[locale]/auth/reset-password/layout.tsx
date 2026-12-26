import SharedLayout from "@/app/auth/reset-password/layout";
import type { Viewport } from "next";
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export const revalidate = false;
export const dynamic = "error";
export default SharedLayout;
