"use client";
import { createShopT } from "@/i18n/shop/messages";

import Input, { type InputProps } from "@/components/ui/input";
import toast from "@/components/ui/toast";
import useCountdown from "@/hooks/useCountdown";
import { useState } from "react";

interface VerificationCodeInputProps extends Omit<InputProps, "type"> {
  interval?: number;
  t?: ReturnType<typeof createShopT>;
  onSend(): Promise<void>;
}

export default function VerificationCodeInput({
  interval = 60,
  onSend,
  t = createShopT("zh-CN"),
  placeholder = t("shopHome.verificationCode"),
  ...rest
}: VerificationCodeInputProps) {
  const [status, setStatus] = useState<"idle" | "sending" | "waiting" | "sent">("idle");
  const [seconds, { start }] = useCountdown(interval, true, () => setStatus("sent"));
  const busy = status === "sending";
  const disabled = rest.disabled || rest.readOnly || busy || status === "waiting";
  async function send() {
    if (disabled) return;
    setStatus("sending");
    const close = toast.loading(t("shopHome.sending"));
    try {
      await onSend();
      start();
      setStatus("waiting");
      toast.success(t("shopHome.codeSent"));
    } catch (error) {
      setStatus(status);
      toast.warning(error instanceof Error ? error.message : t("shopHome.sendFailed"));
    } finally {
      close();
    }
  }
  return (
    <Input
      autoComplete="one-time-code"
      inputMode="numeric"
      maxLength={6}
      pattern="[0-9]{6}"
      {...rest}
      type="text"
      placeholder={placeholder}
      suffix={
        <button
          type="button"
          className="shrink-0 cursor-pointer px-[15px] py-1 text-[14px] text-[var(--action-text)] enabled:hover:underline disabled:cursor-not-allowed disabled:text-[var(--control-disabled-text)] aria-busy:cursor-progress"
          disabled={disabled}
          aria-busy={busy || undefined}
          onClick={send}
        >
          {busy
            ? t("shopHome.sending")
            : status === "idle"
              ? t("shopHome.getCode")
              : t("shopHome.resend")}
          {status === "waiting" && seconds ? ` ${seconds}s` : ""}
        </button>
      }
    />
  );
}
