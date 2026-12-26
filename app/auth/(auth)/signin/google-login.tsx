"use client";
import { setLoginTimezone } from "./login-timezone";
import { useSearchParams } from "next/navigation";
import { useAdminT } from "@/i18n/admin/client";
import { signInWithGoogle } from "@/services/auth";
export default function GoogleLogin({ configured }: { configured: boolean }) {
  const params = useSearchParams();
  const t = useAdminT();
  const label = t(configured ? "auth.google" : "auth.googleUnavailable");
  return (
    <form
      action={signInWithGoogle}
      onSubmit={setLoginTimezone}
      className="inline-flex items-center"
    >
      <input type="hidden" name="timezone" />
      <input type="hidden" name="callback" value={params.get("callback") || "/"} />
      <button
        type="submit"
        disabled={!configured}
        aria-label={label}
        title={label}
        className="flex h-[46px] w-[46px] items-center justify-center rounded-full border border-[var(--color-border)] bg-white cursor-pointer enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.89 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.42 13.72 17.72 9.5 24 9.5Z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.97-2.25 5.49-4.76 7.18l7.73 6C44.38 38.07 46.98 31.99 46.98 24.55Z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.02 24.02 0 0 0 0 21.56l7.98-6.19Z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.28 0-11.58-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
          />
        </svg>
      </button>
    </form>
  );
}
