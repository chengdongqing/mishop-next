"use client";
import { useState } from "react";
import { Alert, Button, Checkbox, Input } from "antd";
export default function Confirm({ id, name }: { id: string; name: string }) {
  const [code, setCode] = useState(""),
    [agreed, setAgreed] = useState(false),
    [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false),
    [error, setError] = useState("");
  async function submit() {
    if (!agreed || busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/oauth/" + encodeURIComponent(id) + "/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ code, confirmed: true }),
        cache: "no-store",
      });
      if (!response.ok) {
        setError(
          response.status === 400
            ? "验证码错误，请核对手机上的六位数字。"
            : "授权已失效，请重新在手机上发起登录。",
        );
        return;
      }
      setDone(true);
    } catch {
      setError("连接失败，请重试。");
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <Alert type="success" showIcon message="授权成功，可以关闭浏览器并返回 MiShop 移动端。" />
    );
  return (
    <div className="space-y-4">
      <p className="font-medium">以 {name} 登录 MiShop 移动端</p>
      <p className="text-sm text-[var(--color-text-secondary)]">
        请输入手机应用中显示的六位确认码。仅在你主动发起登录时继续，不要使用陌生人提供的验证码。
      </p>
      <Input
        value={code}
        inputMode="numeric"
        maxLength={6}
        autoComplete="off"
        aria-label="手机确认码"
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        placeholder="六位确认码"
      />
      <Checkbox checked={agreed} onChange={(e) => setAgreed(e.target.checked)}>
        我确认允许本次手机登录
      </Checkbox>
      <Button
        block
        type="primary"
        disabled={!agreed || code.length !== 6}
        loading={busy}
        onClick={() => void submit()}
      >
        允许登录
      </Button>
      {error && <Alert type="error" showIcon message={error} />}
    </div>
  );
}
