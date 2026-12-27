"use client";
import { GoogleIcon } from "@/components/icons";
import OAuthCallbackField from "./oauth-callback-field";
import { setOAuthLoginContext } from "./login-timezone";
import { useAdminT } from "@/i18n/admin/client";
import { signInWithGoogle } from "@/services/auth";
export default function GoogleLogin({ configured }: { configured: boolean }) {
  const t = useAdminT();
  const label = t(configured ? "auth.google" : "auth.googleUnavailable");
  return (
    <form
      action={signInWithGoogle}
      onSubmit={setOAuthLoginContext}
      className="inline-flex items-center"
    >
      <input type="hidden" name="timezone" />
      <OAuthCallbackField />
      <button
        type="submit"
        disabled={!configured}
        aria-label={label}
        title={label}
        className="flex h-[46px] w-[46px] items-center justify-center rounded-full border border-[var(--color-border)] bg-white cursor-pointer enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleIcon />
      </button>
    </form>
  );
}
