"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Checkbox, Alert } from "antd";
import { QrCodeIcon, KeyIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { useLocale } from "next-intl";
import { parseLocale } from "@/i18n/locales";
import { loginDestination } from "@/modules/auth/redirect";
import Agreement from "../agreement";

const labels = {
  "zh-CN": {
    title: "手机扫码登录",
    back: "返回密码登录",
    refresh: "刷新二维码",
    generate: "生成二维码",
    retry: "重新生成",
    scan: "打开 MiShop 移动端扫一扫，确认浏览器并输入下方验证码。",
    verify: "浏览器确认码",
    waiting: "等待手机确认…",
    expire: "二维码已过期，请重新生成。",
    fail: "扫码登录暂不可用，请重试。",
    done: "登录成功，正在进入商城…",
    caution: "仅在你主动发起登录时确认，切勿将二维码或验证码发给他人。",
  },
  "zh-TW": {
    title: "手機掃碼登入",
    back: "返回密碼登入",
    refresh: "重新整理 QR 碼",
    generate: "生成 QR 碼",
    retry: "重新生成",
    scan: "開啟 MiShop 行動端掃描，確認瀏覽器並輸入下方驗證碼。",
    verify: "瀏覽器確認碼",
    waiting: "等待手機確認…",
    expire: "QR 碼已過期，請重新生成。",
    fail: "掃碼登入暫不可用，請重試。",
    done: "登入成功，正在進入商城…",
    caution: "僅在你主動發起登入時確認，切勿將 QR 碼或驗證碼發給他人。",
  },
  en: {
    title: "Sign in with your phone",
    back: "Return to password sign-in",
    refresh: "Refresh QR code",
    generate: "Generate QR code",
    retry: "Generate again",
    scan: "Open the MiShop mobile scanner, confirm this browser, and enter the verification code below.",
    verify: "Browser verification code",
    waiting: "Waiting for phone confirmation…",
    expire: "This code expired. Generate a new one.",
    fail: "QR sign-in is unavailable. Try again.",
    done: "Signed in. Opening the store…",
    caution:
      "Only approve a sign-in you initiated. Never send the QR code or verification code to someone else.",
  },
  ar: {
    title: "تسجيل الدخول بالهاتف",
    back: "العودة إلى كلمة المرور",
    refresh: "تحديث رمز QR",
    generate: "إنشاء رمز QR",
    retry: "إنشاء رمز جديد",
    scan: "افتح ماسح MiShop على هاتفك، وأكد المتصفح وأدخل رمز التحقق أدناه.",
    verify: "رمز تحقق المتصفح",
    waiting: "بانتظار تأكيد الهاتف…",
    expire: "انتهت صلاحية الرمز. أنشئ رمزًا جديدًا.",
    fail: "تسجيل الدخول غير متاح. حاول مجددًا.",
    done: "تم تسجيل الدخول. جارٍ فتح المتجر…",
    caution: "أكد فقط تسجيل الدخول الذي بدأته، ولا تشارك رمز QR أو رمز التحقق.",
  },
} as const;
type Challenge = {
  id: string;
  expiresAt: string;
  code: string;
  qrPayload: string;
  qrImageDataUrl: string;
};
type Stage = "idle" | "creating" | "waiting" | "expired" | "failed" | "done";
const base = "/api/v1/qr-login";
async function post(path: string, body: object, signal: AbortSignal) {
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify(body),
    signal,
  });
}
export default function QrLogin({ children }: { children: ReactNode }) {
  const panelId = useId();
  const t = labels[parseLocale(useLocale())];
  const [open, setOpen] = useState(false),
    [agreed, setAgreed] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null),
    [stage, setStage] = useState<Stage>("idle");
  const creation = useRef<AbortController | null>(null);
  async function start() {
    if (!agreed || stage === "creating") return;
    creation.current?.abort();
    const controller = new AbortController();
    creation.current = controller;
    setChallenge(null);
    setStage("creating");
    try {
      const reply = await post(base, { agreed: true }, controller.signal);
      if (!reply.ok) throw Error();
      const next: Challenge = await reply.json();
      if (!controller.signal.aborted) {
        setChallenge(next);
        setStage("waiting");
      }
    } catch {
      if (!controller.signal.aborted) setStage("failed");
    }
  }
  function close() {
    creation.current?.abort();
    setOpen(false);
    setChallenge(null);
    setAgreed(false);
    setStage("idle");
  }
  useEffect(() => {
    if (!open || !challenge || stage !== "waiting") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      if (!challenge || controller.signal.aborted) return;
      if (Date.now() >= Date.parse(challenge.expiresAt)) {
        setStage("expired");
        return;
      }
      try {
        const url = base + "/" + encodeURIComponent(challenge.id);
        const response = await fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 404) {
          setStage("expired");
          return;
        }
        if (!response.ok) throw Error();
        const data = await response.json();
        if (data.status === "approved") {
          const completion = await post(url + "/complete", {}, controller.signal);
          if (controller.signal.aborted) return;
          if (!completion.ok) {
            setStage("failed");
            return;
          }
          setStage("done");
          location.assign(loginDestination(new URLSearchParams(location.search).get("callback")));
          return;
        }
        timer = setTimeout(() => void poll(), 1800);
      } catch {
        // Transient network changes may recover before expiry. Avoid an
        // overlapping polling interval and stop entirely when switching back.
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 3000);
      }
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, challenge, stage]);
  useEffect(() => () => creation.current?.abort(), []);
  return (
    <>
      <button
        type="button"
        className="auth-qr-corner"
        aria-label={open ? t.back : t.title}
        title={open ? t.back : t.title}
        aria-controls={panelId}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? <KeyIcon aria-hidden="true" /> : <QrCodeIcon aria-hidden="true" />}
      </button>
      <div hidden={open}>{children}</div>
      <section hidden={!open} id={panelId} data-auth-qr-panel className="auth-qr-panel">
        <div className="text-center">
          <h2 className="text-xl font-semibold">{t.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {t.scan}
          </p>
        </div>
        <div className="relative mx-auto flex size-[190px] max-w-full items-center justify-center overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-white p-2 shadow-sm">
          {challenge ? (
            <img
              src={challenge.qrImageDataUrl}
              alt={t.title}
              width={174}
              height={174}
              className={
                stage === "waiting" || stage === "done" ? "size-full" : "size-full opacity-20"
              }
            />
          ) : (
            <QrCodeIcon className="size-28 text-neutral-300" aria-hidden="true" />
          )}
          {challenge && (stage === "expired" || stage === "failed") && (
            <Button
              icon={<ArrowPathIcon className="size-4" />}
              type="primary"
              className="absolute rounded-full"
              onClick={() => void start()}
            >
              {t.refresh}
            </Button>
          )}
        </div>
        {challenge && stage === "waiting" && (
          <>
            <div className="mx-auto w-fit rounded-full border border-[var(--color-border)] px-5 py-2 text-center">
              <p className="text-xs text-[var(--color-text-secondary)]">{t.verify}</p>
              <p
                dir="ltr"
                data-qr-confirmation-code
                className="mt-1 font-mono text-2xl font-semibold tracking-[.16em]"
              >
                {challenge.code}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <p role="status" className="text-sm text-[var(--color-text-secondary)]">
                {t.waiting}
              </p>
              <Button
                type="text"
                size="small"
                title={t.refresh}
                aria-label={t.refresh}
                icon={<ArrowPathIcon className="size-4" />}
                onClick={() => void start()}
              />
            </div>
          </>
        )}
        {!challenge && (
          <>
            <Checkbox checked={agreed} onChange={(e) => setAgreed(e.target.checked)}>
              <Agreement />
            </Checkbox>
            <Button
              block
              type="primary"
              className="rounded-full"
              disabled={!agreed}
              loading={stage === "creating"}
              onClick={() => void start()}
            >
              {t.generate}
            </Button>
          </>
        )}
        {(stage === "expired" || stage === "failed") && (
          <Alert type="warning" showIcon message={stage === "expired" ? t.expire : t.fail} />
        )}
        {stage === "done" && (
          <p role="status" className="text-center">
            {t.done}
          </p>
        )}
        <p className="text-center text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {t.caution}
        </p>
      </section>
    </>
  );
}
