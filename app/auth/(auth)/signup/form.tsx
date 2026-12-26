"use client";
import "@ant-design/v5-patch-for-react-19";
import { Tooltip } from "antd";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { useShopT } from "@/i18n/shop/client";

import { usePublicHref } from "@/contexts/public-route-locale";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import shopDialog from "@/components/ui/shop-dialog";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { signup } from "@/services/auth";
import { sendEmailVerificationCode } from "@/services/verification-code";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import Agreement from "../agreement";

export default function SignUpForm() {
  const t = useShopT();
  const [{ errors, success, message }, formAction, isPending] = useActionState(signup, {});
  const email = useRef("");
  const router = useRouter();
  const localize = usePublicHref();

  useEffect(() => {
    if (success) {
      shopDialog.alert(t("shopHome.signupSuccess"), () => {
        router.replace(localize(`/auth/signin${location.search}`));
      });
    } else if (message) {
      shopDialog.alert(message);
    }
  }, [message, router, success, t, localize]);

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
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
        <Checkbox
          name="analyticsOptIn"
          value="1"
          preserveSelectionOnReset
          aria-describedby="signup-experience-description"
        >
          {t("shopHome.joinExperienceProgram")}
        </Checkbox>
        <span id="signup-experience-description" className="sr-only">
          {t("shopHome.analyticsDescription")}
        </span>
        <Tooltip
          title={<span className="leading-relaxed">{t("shopHome.analyticsDescription")}</span>}
          placement="top"
          trigger={["hover", "focus", "click"]}
          styles={{ root: { maxWidth: "min(340px, calc(100vw - 32px))" } }}
        >
          <button
            type="button"
            aria-label={t("shopHome.analytics")}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-primary"
          >
            <InformationCircleIcon className="size-5" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        {t("shopHome.signUp")}
      </Button>
    </form>
  );
}
