"use client";
import { usePublicHref } from "@/contexts/public-route-locale";
import styles from "./reset-form.module.css";
import { useShopT } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import shopDialog from "@/components/ui/shop-dialog";
import Select from "@/components/admin/admin-select";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { resetPassword, ResetPasswordState } from "@/services/auth";
import { sendEmailVerificationCode, sendSmsVerificationCode } from "@/services/verification-code";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

const types = [
  {
    key: "email",
    label: "shopHome.email",
  },
  {
    key: "phone",
    label: "shopHome.phone",
  },
] as const;

type ResetTypes = "phone" | "email";

export default function ResetForm() {
  const t = useShopT();
  const [{ errors, success, message }, formAction, isPending] = useActionState(resetPassword, {});
  const [type, setType] = useState<ResetTypes>("email");
  const router = useRouter();
  const localize = usePublicHref();

  useEffect(() => {
    if (success) {
      shopDialog.alert(t("shopHome.resetSuccess"), () => {
        router.replace(localize("/auth/signin"));
      });
    } else if (message) {
      shopDialog.alert(message);
    }
  }, [message, router, success, t, localize]);

  return (
    <form action={formAction} className={"flex flex-col gap-y-5"}>
      <Select
        label={t("shopHome.resetMethod")}
        name={"type"}
        value={type}
        className={`w-full ${styles.method}`}
        size="large"
        options={types.map((item) => ({ value: item.key, label: t(item.label) }))}
        required
        onChange={(value) => setType(value as ResetTypes)}
      />
      {type === "phone" ? <PhoneGroup errors={errors} /> : <EmailGroup errors={errors} />}
      <Input
        name={"password"}
        placeholder={t("shopHome.newPassword")}
        type="password"
        autoComplete="new-password"
        required
        error={!!errors?.password?.length}
        aria-describedby="password-error"
      />
      <FormErrorTips id={"password-error"} errors={errors?.password} />
      <Input
        name={"confirmPassword"}
        placeholder={t("shopHome.confirmNewPassword")}
        type="password"
        autoComplete="new-password"
        required
        error={!!errors?.confirmPassword?.length}
        aria-describedby="confirmPassword-error"
      />
      <FormErrorTips id={"confirmPassword-error"} errors={errors?.confirmPassword} />
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        {t("shopHome.resetPassword")}
      </Button>
    </form>
  );
}

function PhoneGroup({ errors }: { errors?: ResetPasswordState["errors"] }) {
  const t = useShopT();
  const phone = useRef("");

  return (
    <>
      <Input
        name={"identifier"}
        placeholder={t("shopHome.phone")}
        type="tel"
        autoComplete="tel"
        inputMode="numeric"
        required
        error={!!errors?.identifier?.length}
        aria-describedby="phone-error"
        onChange={(value) => {
          phone.current = value;
        }}
      />
      <FormErrorTips id={"phone-error"} errors={errors?.identifier} />
      <VerificationCodeInput
        t={t}
        name={"verificationCode"}
        required
        error={!!errors?.verificationCode?.length}
        aria-describedby="verification-code-error"
        onSend={async () => {
          if (!phone.current.trim()) {
            throw new Error(t("shopHome.enterPhone"));
          } else {
            const res = await sendSmsVerificationCode(phone.current, "reset");
            if (!res.success) {
              throw new Error(res.message);
            }
          }
        }}
      />
      <FormErrorTips id={"verification-code-error"} errors={errors?.verificationCode} />
    </>
  );
}

function EmailGroup({ errors }: { errors?: ResetPasswordState["errors"] }) {
  const t = useShopT();
  const email = useRef("");

  return (
    <>
      <Input
        name={"identifier"}
        placeholder={t("shopHome.email")}
        type={"email"}
        autoComplete="email"
        required
        error={!!errors?.identifier?.length}
        aria-describedby="email-error"
        onChange={(value) => {
          email.current = value;
        }}
      />
      <FormErrorTips id={"email-error"} errors={errors?.identifier} />
      <VerificationCodeInput
        t={t}
        name={"verificationCode"}
        required
        error={!!errors?.verificationCode?.length}
        aria-describedby="verification-code-error"
        onSend={async () => {
          if (!email.current.trim()) {
            throw new Error(t("shopHome.enterEmail"));
          } else {
            const res = await sendEmailVerificationCode(email.current, "reset");
            if (!res.success) {
              throw new Error(res.message);
            }
          }
        }}
      />
      <FormErrorTips id={"verification-code-error"} errors={errors?.verificationCode} />
    </>
  );
}
