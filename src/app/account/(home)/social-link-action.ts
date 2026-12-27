"use server";
import { auth, signIn, unstable_update } from "@/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { userId } from "@/modules/auth/schemas";
import {
  linkConfigured,
  linkCookie,
  linkProvider,
  reserveLink,
  stateHash,
  sessionRotationContext,
} from "@/modules/auth/social-link-state";

import { chinaLoginConfig, isChinaProvider } from "@/modules/auth/china-oauth-config";
import { reserveChinaState, secureStateCookie } from "@/modules/auth/china-oauth-state";
import { sessionId } from "@/modules/auth/device-sessions";
import { unlinkSocialAccount } from "@/modules/auth/social-link-repository";

export async function startSocialLink(form: FormData) {
  const provider = form.get("provider"),
    action = form.get("action");
  const session = await auth();
  const id = userId(session?.user?.id);
  const version = session?.sessionVersion;
  if (!id || !version) redirect("/auth/signin");
  if (!linkProvider(provider) || (action !== "bind" && action !== "unbind"))
    redirect("/account?social=failed");
  if (action === "unbind") {
    const result = await unlinkSocialAccount(id, version, provider);
    if (result !== "unbound") redirect("/account?social=" + result);
    let renewed = false;
    try {
      const renewedSession = await sessionRotationContext.run(
        {
          userId: id,
          previousVersion: version,
          nextVersion: version + 1,
          sessionId: sessionId(session?.sessionId),
        },
        () => unstable_update({}),
      );
      renewed =
        renewedSession?.user?.id === String(id) && renewedSession.sessionVersion === version + 1;
    } catch {
      // Existing sessions are already revoked. Require authentication rather
      // than trying to continue with a stale cookie.
    }
    if (!renewed) redirect("/auth/signin?social=unbound&callback=%2Faccount");
    redirect("/account?social=unbound");
  }
  if (!linkConfigured(provider)) redirect("/account?social=failed");
  let target: string;
  try {
    target = await signIn(
      provider,
      { redirect: false, redirectTo: "/account" },
      provider === "google" ? { prompt: "select_account" } : undefined,
    );
    const url = new URL(target);
    const china = isChinaProvider(provider) ? chinaLoginConfig(provider) : null;
    const states = url.searchParams.getAll("state");
    if (
      states.length !== 1 ||
      !states[0] ||
      states[0].length > 4096 ||
      (!china &&
        url.origin !==
          (provider === "github" ? "https://github.com" : "https://accounts.google.com"))
    )
      throw Error("Invalid OAuth state");
    const store = await cookies();
    const stateCookie = china
      ? store.get(secureStateCookie)?.value
      : (store.get("__Secure-authjs.state")?.value ?? store.get("authjs.state")?.value);
    if (!stateCookie) throw Error("Missing Auth.js state cookie");
    const hash = stateHash(states[0]);
    if (china) target = await reserveChinaState(china, target, stateCookie);
    await reserveLink({
      provider,
      action,
      userId: id,
      sessionVersion: version,
      stateHash: hash,
      cookieHash: stateHash(stateCookie),
    });
    store.set(linkCookie, hash, {
      httpOnly: true,
      sameSite: "lax",
      secure: Boolean(store.get("__Secure-authjs.state")),
      path: "/",
      maxAge: 1200,
    });
  } catch {
    redirect("/account?social=failed");
  }
  redirect(target);
}
