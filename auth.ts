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
import { userId } from "@/modules/auth/schemas";

const wechat = chinaLoginConfig("wechat");
const alipay = chinaLoginConfig("alipay");
export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      id: "password",
      name: "密码登录",
      credentials: { identifier: {}, password: { type: "password" }, timezone: {} },
      authorize: async (credentials, request) => {
        const account = await authenticateWithPassword(credentials);
        if (account)
          await recordSuccessfulLogin(
            Number(account.id),
            "password",
            request,
            credentials.timezone,
          );
        return account;
      },
    }),
    Credentials({
      id: "legacy-password",
      name: "旧账号升级",
      credentials: { identifier: {}, password: { type: "password" }, timezone: {} },
      authorize: async (credentials, request) => {
        const account = await authenticateWithPassword(credentials, true);
        if (account)
          await recordSuccessfulLogin(
            Number(account.id),
            "password",
            request,
            credentials.timezone,
          );
        return account;
      },
    }),
    Credentials({
      id: "email-code",
      name: "邮箱验证码登录",
      credentials: { email: {}, verificationCode: {}, timezone: {} },
      authorize: async (credentials, request) => {
        const account = await authenticateWithEmail(credentials);
        if (account)
          await recordSuccessfulLogin(Number(account.id), "email", request, credentials.timezone);
        return account;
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
    async jwt({ token, user, account }) {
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
        await recordSuccessfulLogin(local.id, provider);
      } else if (user) token.sessionVersion = user.sessionVersion;
      const id = userId(token.sub);
      const version = token.sessionVersion;
      if (!id || typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)
        return null;
      if (!user && !(await sessionIsCurrent(id, version))) return null;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
