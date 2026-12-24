"use client";

import { loginDestination } from "@/modules/auth/redirect";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import popup from "@/components/ui/popup";
import toast from "@/components/ui/toast";
import { signIn } from "@/services/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect } from "react";
import Agreement from "../../agreement";

export default function SignInForm() {
  const [{ errors, success, message }, formAction, isPending] = useActionState(signIn, {});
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
        name={"identifier"}
        autoComplete="username"
        placeholder={"手机号/邮箱"}
        required
        error={!!errors?.identifier?.length}
        aria-describedby="identifier-error"
        defaultValue={"19999999999"}
      />
      <FormErrorTips id={"identifier-error"} errors={errors?.identifier} />
      <Input
        name={"password"}
        autoComplete="current-password"
        placeholder={"密码"}
        type={"password"}
        required
        error={!!errors?.password?.length}
        aria-describedby="password-error"
        defaultValue={"12345678abc"}
      />
      <FormErrorTips id={"password-error"} errors={errors?.password} />
      <Checkbox name={"agreed"} value={"1"} required preserveSelectionOnReset>
        <Agreement />
      </Checkbox>
      <Button type={"submit"} loading={isPending} size="xlarge" className="w-full rounded-sm">
        登录
      </Button>
    </form>
  );
}
