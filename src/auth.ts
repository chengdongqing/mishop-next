import { recordDiagnosticPrincipal } from "@/modules/diagnostics/request-context";
import { qrSignInGrant } from "@/modules/mobile-api/qr-context";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";
import Credentials from "next-auth/providers/credentials";
import NextAuth from "next-auth";
import { authenticateWithPassword, authenticateWithEmail } from "@/modules/auth/authenticate";
import {
  sessionIsCurrent,
  githubId,
  provisionSocialAccount,
  findSocialAccount,
  bindSocialVerifiedEmail,
} from "@/modules/auth/repository";
import { chinaLoginConfig, isChinaProvider } from "@/modules/auth/china-oauth-config";
import { chinaProvider, validChinaIdentity } from "@/modules/auth/china-oauth-protocol";
import { googleId, verifiedGoogleEmail } from "@/modules/auth/google-identity";
import { fetchGithubEmailOutcome } from "@/modules/auth/github-email";
import { recordGithubEmailStatus } from "@/modules/auth/github-email-diagnostics";
import { recordSuccessfulLogin } from "@/modules/auth/login-events";
import {
  loginAuditContext,
  loginAuditMethod,
  loginMetadata,
} from "@/modules/auth/login-audit-context";
import { userId } from "@/modules/auth/schemas";

import { consumeLink, linkContext, sessionRotationContext } from "@/modules/auth/social-link-state";
import { classifyDevice, deviceContext } from "@/modules/auth/device-info";
import {
  createTrackedSession,
  validateTrackedSession,
  rotateTrackedSession,
  revokeSignedSession,
  migrateLegacyTrackedSession,
  legacyDevice,
  sessionId,
  SESSION_MAX_AGE,
} from "@/modules/auth/device-sessions";
import { logoutState } from "@/modules/auth/logout-state";
import { changeSocialLink } from "@/modules/auth/social-link-repository";

const wechat = chinaLoginConfig("wechat");
const alipay = chinaLoginConfig("alipay");
export const { handlers, signIn, signOut, auth, unstable_update } = NextAuth({
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  providers: [
    Credentials({
      id: "qr-mobile",
      name: "手机扫码登录",
      credentials: {},
      authorize: async () => {
        const grant = qrSignInGrant.getStore();
        if (!grant || grant.used) return null;
        grant.used = true;
        return {
          id: grant.id,
          sessionVersion: grant.sessionVersion,
          sessionDevice: grant.sessionDevice,
          sessionLoginMetadata: grant.sessionLoginMetadata,
        };
      },
    }),
    Credentials({
      id: "password",
      name: "密码登录",
      credentials: { identifier: {}, password: { type: "password" }, timezone: {}, agreed: {} },
      authorize: async (credentials, request) => {
        if (credentials.agreed !== "1") return null;
        const account = await authenticateWithPassword(credentials);
        return account
          ? {
              ...account,
              sessionDevice: classifyDevice(request.headers.get("user-agent")),
              sessionLoginMetadata: loginMetadata(request, credentials.timezone),
            }
          : null;
      },
    }),
    Credentials({
      id: "email-code",
      name: "邮箱验证码登录",
      credentials: { email: {}, verificationCode: {}, timezone: {}, agreed: {} },
      authorize: async (credentials, request) => {
        if (credentials.agreed !== "1") return null;
        const account = await authenticateWithEmail(credentials);
        return account
          ? {
              ...account,
              sessionDevice: classifyDevice(request.headers.get("user-agent")),
              sessionLoginMetadata: loginMetadata(request, credentials.timezone),
            }
          : null;
      },
    }),
    ...(process.env.AUTH_GITHUB_ID?.trim() && process.env.AUTH_GITHUB_SECRET?.trim()
      ? [
          GitHub({
            clientId: process.env.AUTH_GITHUB_ID.trim(),
            clientSecret: process.env.AUTH_GITHUB_SECRET.trim(),
            authorization: { params: { scope: "read:user user:email" } },
            checks: ["state", "pkce"],
            userinfo: "https://api.github.com/user",
            profile(profile) {
              const id = githubId(profile.id);
              if (!id) throw new Error("Invalid GitHub identity");
              return { id, name: null, email: null, image: null };
            },
          }),
        ]
      : []),
    ...(process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim()
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID.trim(),
            clientSecret: process.env.AUTH_GOOGLE_SECRET.trim(),
            authorization: { params: { scope: "openid email profile" } },
            checks: ["state", "pkce", "nonce"],
            profile(profile) {
              const id = googleId(profile.sub);
              if (!id) throw new Error("Invalid Google identity");
              return { id, name: null, email: null, image: null };
            },
          }),
        ]
      : []),
    ...(wechat ? [chinaProvider(wechat)] : []),
    ...(alipay ? [chinaProvider(alipay)] : []),
  ],
  pages: { signIn: "/auth/signin", error: "/auth/signin" },
  events: {
    async signOut(event) {
      if (!("token" in event) || !event.token) return;
      const id = userId(event.token.sub),
        version = event.token.sessionVersion;
      if (
        id &&
        typeof version === "number" &&
        !(await revokeSignedSession(id, version, event.token))
      ) {
        const state = logoutState.getStore();
        if (state) state.failed = true;
        throw Error("Session revocation unavailable");
      }
    },
  },
  callbacks: {
    async signIn({ account, profile }) {
      const provider = account?.provider;
      if (provider !== "github" && provider !== "google" && !isChinaProvider(provider)) return true;
      const id =
        provider === "github"
          ? githubId(profile?.id)
          : provider === "google"
            ? googleId(profile?.sub)
            : validChinaIdentity(profile?.id);
      const linking = linkContext.getStore();
      if (linking) {
        if (
          !id ||
          id !== account?.providerAccountId ||
          provider !== linking.intent.provider ||
          !(await consumeLink(linking.raw, linking.intent))
        )
          return "/account?social=failed";
        const result = await changeSocialLink(linking.intent, id);
        return "/account?social=" + result;
      }
      if (!id || id !== account?.providerAccountId) return false;
      const label =
        typeof profile?.name === "string"
          ? profile.name
          : typeof profile?.login === "string"
            ? profile.login
            : null;
      const local = await provisionSocialAccount(provider, id, label?.slice(0, 255) || null);
      if (!local?.enabled) return false;
      if (provider === "github") {
        if (local.email || local.emailVerifiedAt) {
          await recordGithubEmailStatus(local.id, "already_present");
        } else {
          const outcome = await fetchGithubEmailOutcome(account.access_token, account.scope);
          if (outcome.reason === "verified") {
            try {
              const result = await bindSocialVerifiedEmail(local.id, outcome.email);
              await recordGithubEmailStatus(
                local.id,
                result === "collision"
                  ? "email_already_used"
                  : result === "bound"
                    ? "bound"
                    : "binding_unchanged",
              );
            } catch {
              await recordGithubEmailStatus(local.id, "binding_failed");
            }
          } else await recordGithubEmailStatus(local.id, outcome.reason, outcome.status);
        }
      } else if (provider === "google" && !local.email && !local.emailVerifiedAt) {
        const verifiedEmail = verifiedGoogleEmail(profile);
        if (verifiedEmail) await bindSocialVerifiedEmail(local.id, verifiedEmail);
      }
      return true;
    },
    async jwt({ token, user, account, trigger }) {
      if (
        account &&
        (account.provider === "github" ||
          account.provider === "google" ||
          isChinaProvider(account.provider))
      ) {
        const provider = account.provider;
        const id =
          provider === "github"
            ? githubId(account.providerAccountId)
            : provider === "google"
              ? googleId(account.providerAccountId)
              : validChinaIdentity(account.providerAccountId);
        const local = id && (await findSocialAccount(provider, id));
        if (!local || !local.enabled) return null;
        token.sub = String(local.id);
        token.sessionVersion = local.sessionVersion;
        delete token.name;
        delete token.email;
        delete token.picture;
      } else if (user) token.sessionVersion = user.sessionVersion;
      const id = userId(token.sub);
      // Ignore all client-supplied update data. Only the direct unlink server
      // action establishes this trusted in-process rotation context.
      const rotation = sessionRotationContext.getStore();
      const sid =
        sessionId(token.sid) ??
        (rotation && token.sid === undefined && id && typeof token.sessionVersion === "number"
          ? (legacyDevice(id, token.sessionVersion, token)?.id ?? null)
          : null);
      if (trigger === "update" && rotation) {
        if (
          id !== rotation.userId ||
          token.sessionVersion !== rotation.previousVersion ||
          (token.sid !== undefined && !sid) ||
          sid !== rotation.sessionId ||
          !(await sessionIsCurrent(rotation.userId, rotation.nextVersion))
        )
          return null;
        if (
          sid &&
          !(await rotateTrackedSession(
            rotation.userId,
            sid,
            rotation.previousVersion,
            rotation.nextVersion,
          ))
        )
          return null;
        token.sessionVersion = rotation.nextVersion;
        if (sid) token.sid = sid;
      }
      const version = token.sessionVersion;
      if (!id || typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)
        return null;
      if (account && user) {
        const device = user.sessionDevice ?? deviceContext.getStore();
        const source = account.provider === "qr-mobile" ? qrSignInGrant.getStore() : undefined;
        if (
          account.provider === "qr-mobile" &&
          (!source || source.id !== String(id) || source.sessionVersion !== version)
        )
          return null;
        const newSid = source
          ? await createTrackedSession(
              id,
              version,
              account.provider,
              device,
              source.sourceSessionId,
            )
          : await createTrackedSession(id, version, account.provider, device);
        if (!newSid) throw new Error("Login session could not be registered");
        token.sid = newSid;
        const method = loginAuditMethod(account.provider);
        if (method)
          await recordSuccessfulLogin(
            id,
            method,
            user.sessionLoginMetadata ?? loginAuditContext.getStore(),
          );
      } else if (token.sid !== undefined) {
        if (!sid || !(await validateTrackedSession(id, version, sid))) return null;
      } else {
        const migrated = await migrateLegacyTrackedSession(id, version, token);
        if (!migrated) return null;
        token.sid = migrated;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      recordDiagnosticPrincipal(userId(token.sub));
      if (typeof token.sessionVersion === "number") session.sessionVersion = token.sessionVersion;
      const sid = sessionId(token.sid);
      if (sid) session.sessionId = sid;
      return session;
    },
  },
});
