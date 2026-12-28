import "server-only";
import { z } from "zod";
import { auth } from "@/auth";
import { readOAuthAvailability } from "@/modules/auth/provider-availability";
import { validateTrackedSession, sessionId } from "@/modules/auth/device-sessions";
import { classifyDevice } from "@/modules/auth/device-info";
import { userId } from "@/modules/auth/schemas";
import { admitted } from "@/modules/mobile-api/admission";
import { api, ApiError, appOrigin, json } from "./http";
import { finishMobileLogin } from "./account";
import {
  reserveChallenge,
  inspectChallenge,
  hashProof,
  approveChallenge,
  exchangeChallenge,
  validChallenge,
} from "@/modules/mobile-api/challenge-state";

export const oauthProviders = ["wechat", "alipay", "github", "google"] as const;
const providerSchema = z.enum(oauthProviders);
const verifier = z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/);
const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const ttlSeconds = 300;
export function mobileOAuthBrowserPath(id: string) {
  return "/auth/mobile-oauth?challenge=" + encodeURIComponent(id);
}
export async function browserOAuthStatus(id: string) {
  const challenge = await inspectChallenge("oauth", id);
  const provider = providerSchema.safeParse(challenge?.provider);
  if (!challenge || !provider.success) return null;
  return { ...challenge, provider: provider.data };
}
export const providersGet = api(async () => readOAuthAvailability());
export const oauthStart = api(async (request) => {
  const { provider, codeChallenge } = await json(
    request,
    z.strictObject({ provider: providerSchema, codeChallenge: proof, agreed: z.literal(true) }),
  );
  if (!(await readOAuthAvailability())[provider]) throw new ApiError(409, "provider_unavailable");
  if (!(await admitted("oauth_start", "all", 100, 60))) throw new ApiError(429, "rate_limited");
  const proofHash = Buffer.from(codeChallenge, "base64url").toString("hex");
  if (Buffer.from(proofHash, "hex").toString("base64url") !== codeChallenge)
    throw new ApiError(400, "invalid_input");
  const data = await reserveChallenge(
    "oauth",
    proofHash,
    classifyDevice(request.headers.get("user-agent")),
    appOrigin(request),
    ttlSeconds,
    provider,
  );
  return { ...data, browserPath: mobileOAuthBrowserPath(data.id) };
});
export const oauthAllow = api(
  async (request, params) => {
    const id = params.id;
    if (!validChallenge(id)) throw new ApiError(404, "challenge_unavailable");
    const { code } = await json(
      request,
      z.strictObject({ code: z.string().regex(/^\d{6}$/), confirmed: z.literal(true) }),
    );
    const session = await auth();
    const user = userId(session?.user?.id),
      version = session?.sessionVersion,
      sid = sessionId(session?.sessionId);
    if (
      !user ||
      typeof version !== "number" ||
      !sid ||
      !(await validateTrackedSession(user, version, sid))
    )
      throw new ApiError(401, "authentication_required");
    if (!(await admitted("oauth_allow", String(user), 10, 60)))
      throw new ApiError(429, "rate_limited");
    const outcome = await approveChallenge("oauth", id, code, {
      userId: user,
      version,
      sessionId: sid,
    });
    if (outcome === "mismatch") throw new ApiError(400, "verification_code_mismatch");
    if (outcome !== "approved") throw new ApiError(409, "challenge_unavailable");
    return { ok: true };
  },
  { browserOnly: true },
);
export const oauthExchange = api(async (request, params) => {
  const id = params.id;
  if (!validChallenge(id)) throw new ApiError(404, "challenge_unavailable");
  const { codeVerifier } = await json(request, z.strictObject({ codeVerifier: verifier }));
  if (!(await admitted("oauth_exchange", id, 180, 300))) throw new ApiError(429, "rate_limited");
  const exchange = await exchangeChallenge("oauth", id, hashProof(codeVerifier));
  if (!exchange) throw new ApiError(404, "challenge_unavailable");
  if (exchange.status === "pending") return exchange;
  const { principal } = exchange;
  if (!(await validateTrackedSession(principal.userId, principal.version, principal.sessionId)))
    throw new ApiError(401, "authentication_required");
  const credentials = await finishMobileLogin(
    request,
    { id: String(principal.userId), sessionVersion: principal.version },
    "oauth-handoff",
    undefined,
    principal.sessionId,
  );
  return { status: "approved", ...credentials };
});
