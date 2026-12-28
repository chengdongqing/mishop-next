import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { auth, signIn } from "@/auth";
import { classifyDevice } from "@/modules/auth/device-info";
import { loginMetadata } from "@/modules/auth/login-audit-context";
import { validateTrackedSession } from "@/modules/auth/device-sessions";
import { verifyMobileRequest } from "@/modules/mobile-api/token";
import { admitted } from "@/modules/mobile-api/admission";
import { api, ApiError, privateApi, requestOriginAllowed, appOrigin, json, empty } from "./http";
import { sessionMode } from "./session-mode";
import { qrSignInGrant } from "@/modules/mobile-api/qr-context";
import { qrImageDataUrl } from "@/modules/mobile-api/qr-image";
import {
  approveQrChallenge,
  consumeQrChallenge,
  createQrChallenge,
  inspectQrChallenge,
  qrLifetimeSeconds,
  validChallenge,
} from "@/modules/mobile-api/qr-state";

const cookieName = "mishop_qr_browser";
const path = "/api/v1/qr-login";
function cookieSettings(request: Request) {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: appOrigin(request).startsWith("https://"),
    path,
    maxAge: qrLifetimeSeconds,
  };
}
function challengeId(raw: unknown) {
  if (!validChallenge(raw)) throw new ApiError(404, "challenge_unavailable");
  return raw;
}
async function browserSecret(id: string) {
  const value = (await cookies()).get(cookieName)?.value;
  const [cookieId, secret] = value?.split(".") ?? [];
  return cookieId === id && validChallenge(secret) ? secret : undefined;
}

export const qrCreate = api(
  async (request) => {
    await json(request, z.strictObject({ agreed: z.literal(true) }));
    const mode = sessionMode(request);
    if (mode === "native") throw new ApiError(400, "invalid_input");
    if (await auth()) throw new ApiError(409, "already_signed_in");
    if (!(await admitted("qr_create", "all", 100, 60))) throw new ApiError(429, "rate_limited");
    const data = await createQrChallenge(
      classifyDevice(request.headers.get("user-agent")),
      appOrigin(request),
    );
    const qrPayload = "mishop://login?challenge=" + data.id;
    const response = NextResponse.json({
      id: data.id,
      expiresAt: data.expiresAt,
      code: data.code,
      qrPayload,
      qrImageDataUrl: await qrImageDataUrl(qrPayload),
    });
    response.cookies.set(cookieName, data.id + "." + data.secret, cookieSettings(request));
    return response;
  },
  { browserOnly: true },
);

export const qrInspect = api(async (request, params) => {
  const id = challengeId(params.id);
  const mobile = request.headers.has("authorization");
  if (mobile) {
    if (!(await verifyMobileRequest(request))) throw new ApiError(401, "authentication_required");
  } else if (!requestOriginAllowed(request, true)) throw new ApiError(403, "origin_not_allowed");
  const secret = mobile ? undefined : await browserSecret(id);
  const data = await inspectQrChallenge(id, secret, !mobile);
  if (!data) throw new ApiError(404, "challenge_unavailable");
  return data;
});
export const qrApprove = privateApi(async (request, params, principal) => {
  const id = challengeId(params.id);
  const { code } = await json(
    request,
    z.strictObject({ code: z.string().regex(/^\d{6}$/), confirmed: z.literal(true) }),
  );
  if (!principal) throw new ApiError(401, "authentication_required");
  if (!(await admitted("qr_approve", String(principal.userId), 10, 60)))
    throw new ApiError(429, "rate_limited");
  const approved = await approveQrChallenge(id, code, principal);
  if (approved === "mismatch")
    throw new ApiError(400, "verification_code_mismatch", "验证码不正确");
  if (approved !== "approved") throw new ApiError(409, "challenge_unavailable");
  return { ok: true };
});
export const qrComplete = api(
  async (request, params) => {
    const id = challengeId(params.id);
    await json(request, empty);
    const mode = sessionMode(request);
    if (mode === "native") throw new ApiError(400, "invalid_input");
    if (await auth()) throw new ApiError(409, "already_signed_in");
    const secret = await browserSecret(id);
    // The browser secret is HttpOnly, independent from the public QR challenge.
    // Atomic consumption occurs before creating a new ordinary web session.
    const identity = await consumeQrChallenge(id, secret);
    (await cookies()).set(cookieName, "", { ...cookieSettings(request), maxAge: 0 });
    if (
      !identity ||
      !(await validateTrackedSession(identity.userId, identity.version, identity.sessionId))
    )
      throw new ApiError(409, "challenge_unavailable");
    if (mode === "web") {
      const { finishMobileLogin } = await import("./account");
      const login = await finishMobileLogin(
        request,
        { id: String(identity.userId), sessionVersion: identity.version },
        "qr-mobile",
        undefined,
        identity.sessionId,
      );
      return { ok: true, ...login };
    }
    const grant = {
      id: String(identity.userId),
      sessionVersion: identity.version,
      sourceSessionId: identity.sessionId,
      sessionDevice: classifyDevice(request.headers.get("user-agent")),
      sessionLoginMetadata: loginMetadata(request, undefined),
      used: false,
    };
    await qrSignInGrant.run(grant, () => signIn("qr-mobile", { redirect: false, redirectTo: "/" }));
    return { ok: true };
  },
  { browserOnly: true },
);
