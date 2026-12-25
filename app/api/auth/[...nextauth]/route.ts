import { handlers } from "@/auth";
import { NextRequest } from "next/server";
import { chinaLoginConfig, isChinaProvider } from "@/modules/auth/china-oauth-config";
import { restoreChinaCallback, secureStateCookie } from "@/modules/auth/china-oauth-state";
function chinaRoute(request: NextRequest) {
  const match = /^\/api\/auth\/(signin|callback)\/(wechat|alipay)$/.exec(request.nextUrl.pathname);
  return match && isChinaProvider(match[2]) ? { action: match[1], provider: match[2] } : null;
}
function fail() {
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/auth/signin?error=OAuthCallback",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
export async function GET(request: NextRequest) {
  const route = chinaRoute(request);
  if (!route) return handlers.GET(request);
  if (route.action !== "callback") return fail();
  const config = chinaLoginConfig(route.provider);
  if (!config) return fail();
  try {
    const normalized = await restoreChinaCallback(
      config,
      new URL(request.url),
      request.cookies.get(secureStateCookie)?.value,
    );
    if (!normalized) return fail();
    return handlers.GET(new NextRequest(normalized, { headers: request.headers, method: "GET" }));
  } catch {
    return fail();
  }
}
export async function POST(request: NextRequest) {
  // PC website login providers use GET callbacks. Initiation must go through
  // the server action that reserves the short state; never accept raw bypasses.
  if (chinaRoute(request)) return fail();
  return handlers.POST(request);
}
