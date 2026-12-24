import { auth } from "@/auth";
import { NextResponse } from "next/server";

export const proxy = auth((req) => {
  if (!req.auth?.user?.id) {
    const url = new URL("/auth/signin", req.nextUrl.origin);
    url.searchParams.set("callback", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
});
export const config = {
  matcher: [
    "/cart/checkout/:path*",
    "/account/:path*",
    "/orders/:path*",
    "/user/:path*",
    "/admin/:path*",
  ],
};
