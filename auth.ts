import Credentials from "next-auth/providers/credentials";
import NextAuth from "next-auth";
import { authenticateWithPassword, authenticateWithSms } from "@/modules/auth/authenticate";
import { sessionIsCurrent } from "@/modules/auth/repository";
import { userId } from "@/modules/auth/schemas";

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      id: "password",
      name: "密码登录",
      credentials: { identifier: {}, password: { type: "password" } },
      authorize: authenticateWithPassword,
    }),
    Credentials({
      id: "sms",
      name: "短信登录",
      credentials: { phone: {}, verificationCode: {} },
      authorize: authenticateWithSms,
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
