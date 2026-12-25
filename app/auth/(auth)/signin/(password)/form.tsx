"use client";
import { useAdminT } from "@/i18n/admin/client";

import { loginDestination } from "@/modules/auth/redirect";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import popup from "@/components/ui/popup";
import toast from "@/components/ui/toast";
import { signIn, signInLegacy } from "@/services/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect } from "react";
import Agreement from "../../agreement";

export default function SignInForm({ legacy = false }: { legacy?: boolean }) {
  const t = useAdminT();
  const [{ errors, success, message }, formAction, isPending] = useActionState(
    legacy ? signInLegacy : signIn,
    {},
  );
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (success) {
      toast.success(t("auth.success"));

      const callback = searchParams.get("callback");
      router.replace(legacy && !callback ? "/account" : loginDestination(callback));
    } else if (message) {
      popup.alert(message);
    }
  }, [searchParams, message, router, success, t, legacy]);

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
        name={"identifier"}
        autoComplete="username"
        placeholder={t(legacy ? "auth.phone" : "auth.email")}
        type={legacy ? "tel" : "email"}
        required
        error={!!errors?.identifier?.length}
        aria-describedby="identifier-error"
      />
      <FormErrorTips id={"identifier-error"} errors={errors?.identifier} />
      <Input
        name={"password"}
        autoComplete="current-password"
        placeholder={t("auth.password")}
        type={"password"}
        required
        error={!!errors?.password?.length}
        aria-describedby="password-error"
      />
      <FormErrorTips id={"password-error"} errors={errors?.password} />
      <Checkbox name={"agreed"} value={"1"} required preserveSelectionOnReset>
        <Agreement />
      </Checkbox>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        {t("auth.login")}
      </Button>
    </form>
  );
}
