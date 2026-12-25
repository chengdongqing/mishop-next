"use client";
import { useShopT } from "@/i18n/shop/client";
import { useAdminT } from "@/i18n/admin/client";

import { loginDestination } from "@/modules/auth/redirect";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import popup from "@/components/ui/popup";
import toast from "@/components/ui/toast";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { signInByCode } from "@/services/auth";
import { sendEmailVerificationCode } from "@/services/verification-code";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import Agreement from "../../agreement";

export default function SignInForm() {
  const t = useAdminT();
  const shopT = useShopT();
  const [{ errors, success, message }, formAction, isPending] = useActionState(signInByCode, {});
  const email = useRef("");
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (success) {
      toast.success(t("auth.success"));

      const callback = searchParams.get("callback");
      router.replace(loginDestination(callback));
    } else if (message) {
      popup.alert(message);
    }
  }, [searchParams, message, router, success, t]);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const field = event.currentTarget.elements.namedItem("timezone");
        if (field instanceof HTMLInputElement)
          field.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      }}
      className={"flex flex-col gap-y-5"}
    >
      <input type="hidden" name="timezone" />
      <Input
        name={"email"}
        placeholder={t("auth.email")}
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
        t={shopT}
        name={"verificationCode"}
        required
        error={!!errors?.verificationCode?.length}
        aria-describedby="verification-code-error"
        onSend={async () => {
          if (email.current.trim()) {
            const res = await sendEmailVerificationCode(email.current, "login");
            if (!res.success) {
              throw new Error(res.message);
            }
          } else {
            throw new Error(t("auth.emailRequired"));
          }
        }}
      />
      <FormErrorTips id={"verification-code-error"} errors={errors?.verificationCode} />
      <Checkbox name={"agreed"} value={"1"} required preserveSelectionOnReset>
        <Agreement />
      </Checkbox>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        {t("auth.login")}
      </Button>
    </form>
  );
}
