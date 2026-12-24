"use client";

import { loginDestination } from "@/modules/auth/redirect";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import popup from "@/components/ui/popup";
import toast from "@/components/ui/toast";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { signInByCode } from "@/services/auth";
import { sendSmsVerificationCode } from "@/services/verification-code";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import Agreement from "../../agreement";

export default function SignInForm() {
  const [{ errors, success, message }, formAction, isPending] = useActionState(signInByCode, {});
  const phone = useRef("");
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (success) {
      toast.success("登录成功！");

      const callback = searchParams.get("callback");
      router.replace(loginDestination(callback));
    } else if (message) {
      popup.alert(message);
    }
  }, [searchParams, message, router, success]);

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
        name={"phone"}
        placeholder={"手机号"}
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        required
        error={!!errors?.phone?.length}
        aria-describedby="phone-error"
        onChange={(value) => {
          phone.current = value;
        }}
      />
      <FormErrorTips id={"phone-error"} errors={errors?.phone} />
      <VerificationCodeInput
        name={"verificationCode"}
        required
        error={!!errors?.verificationCode?.length}
        aria-describedby="verification-code-error"
        onSend={async () => {
          if (phone.current.trim()) {
            const res = await sendSmsVerificationCode(phone.current, "login");
            if (!res.success) {
              throw new Error(res.message);
            }
          } else {
            throw new Error("请输入手机号");
          }
        }}
      />
      <FormErrorTips id={"verification-code-error"} errors={errors?.verificationCode} />
      <span className={"text-xs text-[var(--color-text-secondary)]"}>
        未注册的手机号验证后将自动创建小米账号
      </span>
      <Checkbox name={"agreed"} value={"1"} required preserveSelectionOnReset>
        <Agreement />
      </Checkbox>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        登录
      </Button>
    </form>
  );
}
