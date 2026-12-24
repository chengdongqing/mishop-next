import Credentials from "next-auth/providers/credentials";
import NextAuth from "next-auth";
import { authenticateWithPassword, authenticateWithSms } from "@/modules/auth/authenticate";
import { sessionIsCurrent } from "@/modules/auth/repository";
import { recordSuccessfulLogin } from "@/modules/auth/login-events";
import { userId } from "@/modules/auth/schemas";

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
      id: "sms",
      name: "短信登录",
      credentials: { phone: {}, verificationCode: {}, timezone: {} },
      authorize: async (credentials, request) => {
        const account = await authenticateWithSms(credentials);
        if (account)
          await recordSuccessfulLogin(Number(account.id), "sms", request, credentials.timezone);
        return account;
      },
    }),
  ],
  pages: { signIn: "/auth/signin" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.sessionVersion = user.sessionVersion;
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
