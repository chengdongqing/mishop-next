"use client";

import Input, { type InputProps } from "@/components/ui/input";
import toast from "@/components/ui/toast";
import useCountdown from "@/hooks/useCountdown";
import { useState } from "react";
import styles from "./styles.module.css";

interface VerificationCodeInputProps extends Omit<InputProps, "type"> {
  interval?: number;
  onSend(): Promise<void>;
}

export default function VerificationCodeInput({
  interval = 60,
  onSend,
  placeholder = "验证码",
  ...rest
}: VerificationCodeInputProps) {
  const [status, setStatus] = useState<"idle" | "sending" | "waiting" | "sent">("idle");
  const [seconds, { start }] = useCountdown(interval, true, () => setStatus("sent"));
  const busy = status === "sending";
  const disabled = rest.disabled || rest.readOnly || busy || status === "waiting";
  async function send() {
    if (disabled) return;
    setStatus("sending");
    const close = toast.loading("发送中...");
    try {
      await onSend();
      start();
      setStatus("waiting");
      toast.success("发送成功，请注意查收");
    } catch (error) {
      setStatus(status);
      toast.warning(error instanceof Error ? error.message : "发送失败，请稍后重试");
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
          className={styles.btn_send}
          disabled={disabled}
          aria-busy={busy || undefined}
          onClick={send}
        >
          {busy ? "发送中…" : status === "idle" ? "获取验证码" : "重新发送"}
          {status === "waiting" && seconds ? ` ${seconds}s` : ""}
        </button>
      }
    />
  );
}
