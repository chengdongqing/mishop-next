"use client";
import { setLoginTimezone } from "./login-timezone";
import { GithubOutlined } from "@ant-design/icons";
import { useSearchParams } from "next/navigation";
import { useAdminT } from "@/i18n/admin/client";
import { signInWithGithub } from "@/services/auth";
export default function GithubLogin({ configured }: { configured: boolean }) {
  const params = useSearchParams();
  const t = useAdminT();
  const label = t(configured ? "auth.github" : "auth.githubUnavailable");
  return (
    <form
      action={signInWithGithub}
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
        className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[var(--color-text-primary)] text-[var(--color-bg)] text-3xl cursor-pointer enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GithubOutlined />
      </button>
    </form>
  );
}

export function OAuthError() {
  const params = useSearchParams();
  const t = useAdminT();
  return params.has("error") ? (
    <p className="mt-3 text-center text-sm text-[var(--color-error)]" role="alert">
      {t("auth.oauthError")}
    </p>
  ) : null;
}
