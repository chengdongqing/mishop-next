"use client";
import { setLoginTimezone } from "./login-timezone";
import { useSearchParams } from "next/navigation";
import { useAdminT } from "@/i18n/admin/client";
import { signInWithAlipay, signInWithWechat } from "@/services/auth";
import { AlipayIcon, WeChatIcon } from "./icons";
export default function ChinaLogin({
  provider,
  configured,
}: {
  provider: "wechat" | "alipay";
  configured: boolean;
}) {
  const t = useAdminT(),
    params = useSearchParams();
  const label = t(
    provider === "wechat"
      ? configured
        ? "auth.wechat"
        : "auth.wechatUnavailable"
      : configured
        ? "auth.alipay"
        : "auth.alipayUnavailable",
  );
  const Icon = provider === "wechat" ? WeChatIcon : AlipayIcon;
  return (
    <form
      action={provider === "wechat" ? signInWithWechat : signInWithAlipay}
      onSubmit={setLoginTimezone}
      className="inline-flex items-center"
    >
      <input type="hidden" name="timezone" />
      <input type="hidden" name="callback" value={params.get("callback") || "/"} />
      <button
        type="submit"
        aria-label={label}
        title={label}
        disabled={!configured}
        className="flex size-[46px] items-center justify-center cursor-pointer enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Icon aria-hidden="true" className="size-[46px]" />
      </button>
    </form>
  );
}
