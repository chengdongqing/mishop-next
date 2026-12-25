"use client";
import { useShopT } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import popup from "@/components/ui/popup";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { signup } from "@/services/auth";
import { sendEmailVerificationCode } from "@/services/verification-code";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import Agreement from "../agreement";

export default function SignUpForm() {
  const t = useShopT();
  const [{ errors, success, message }, formAction, isPending] = useActionState(signup, {});
  const email = useRef("");
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (success) {
      popup.alert(t("shopHome.signupSuccess"), () => {
        router.replace(`/auth/signin?${searchParams.toString()}`);
      });
    } else if (message) {
      popup.alert(message);
    }
  }, [message, router, searchParams, success, t]);

  return (
    <form action={formAction} className={"flex flex-col gap-y-5"}>
      <Input
        name={"email"}
        placeholder={t("shopHome.email")}
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        error={!!errors?.email?.length}
        aria-describedby="email-error"
        onChange={(value) => {
          email.current = value;
        }}
      />
      <FormErrorTips id={"email-error"} errors={errors?.email} />
      <VerificationCodeInput
        t={t}
        name={"verificationCode"}
        required
        error={!!errors?.verificationCode?.length}
        aria-describedby="verification-code-error"
        onSend={async () => {
          if (email.current.trim()) {
            const res = await sendEmailVerificationCode(email.current, "signup");
            if (!res.success) {
              throw new Error(res.message);
            }
          } else {
            throw new Error(t("shopHome.enterEmail"));
          }
        }}
      />
      <FormErrorTips id={"verification-code-error"} errors={errors?.verificationCode} />
      <Input
        name={"password"}
        placeholder={t("shopHome.password")}
        type="password"
        autoComplete="new-password"
        required
        error={!!errors?.password?.length}
        aria-describedby="password-error"
      />
      <FormErrorTips id={"password-error"} errors={errors?.password} />
      <Input
        name={"confirmPassword"}
        placeholder={t("shopHome.confirmPassword")}
        type="password"
        autoComplete="new-password"
        required
        error={!!errors?.confirmPassword?.length}
        aria-describedby="confirm-password-error"
      />
      <FormErrorTips id={"confirm-password-error"} errors={errors?.confirmPassword} />
      <Checkbox name={"agreed"} value={"1"} required preserveSelectionOnReset>
        <Agreement />
      </Checkbox>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        {t("shopHome.signUp")}
      </Button>
    </form>
  );
}
