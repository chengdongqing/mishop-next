import { createShopT } from "@/i18n/shop/messages";
type ShopT = ReturnType<typeof createShopT>;
import Link from "next/link";
import { Button } from "antd";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import shopDialog from "@/components/ui/shop-dialog";
import { modifyPassword } from "@/services/users";
import { useActionState, useEffect } from "react";

function PasswordModify({
  onOk,
  onCancel,
  t,
  setBusy,
}: {
  onOk: () => void;
  onCancel: () => void;
  t: ShopT;
  setBusy: (busy: boolean) => void;
}) {
  const [{ errors, success }, formAction, isPending] = useActionState(modifyPassword, {});

  useEffect(() => {
    setBusy(isPending);
    return () => setBusy(false);
  }, [isPending, setBusy]);

  useEffect(() => {
    if (success) {
      setTimeout(onOk);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);

  return (
    <div className={"p-[20_25]"}>
      <h3 className={"text-center text-lg leading-[40px]"}>{t("shopHome.changePassword")}</h3>
      <p className="text-sm text-center">{t("shopHome.passwordSignout")}</p>
      <form action={formAction} className={"mt-5 flex flex-col gap-y-5"}>
        <Input
          name="currentPassword"
          placeholder={t("shopHome.currentPassword")}
          type="password"
          required
          error={!!errors?.currentPassword?.length}
          aria-describedby="current-password-error"
        />
        <FormErrorTips id="current-password-error" errors={errors?.currentPassword} />
        <Link className="text-primary text-sm" href="/auth/reset-password" onClick={onCancel}>
          {t("shopHome.forgotPassword")}
        </Link>
        <Input
          name={"password"}
          placeholder={t("shopHome.enterNewPassword")}
          type={"password"}
          required
          error={!!errors?.password?.length}
          aria-describedby="password-error"
        />
        <FormErrorTips id={"password-error"} errors={errors?.password} />
        <Input
          name={"confirmPassword"}
          placeholder={t("shopHome.confirmNewPassword")}
          type={"password"}
          required
          error={!!errors?.confirmPassword?.length}
          aria-describedby="confirm-password-error"
        />
        <FormErrorTips id={"confirm-password-error"} errors={errors?.confirmPassword} />
        <div className={"mt-5 flex gap-x-5"}>
          <Button className="flex-1" size="large" disabled={isPending} onClick={onCancel}>
            {t("shopHome.cancel")}
          </Button>
          <Button
            htmlType="submit"
            type="primary"
            size="large"
            loading={isPending}
            className="flex-1"
          >
            {t("shopHome.confirm")}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function openPasswordModifyPopup(onOk: () => void, t: ShopT = createShopT("zh-CN")) {
  shopDialog.open({
    footer: null,
    width: 450,
    content: (close, setBusy) => (
      <PasswordModify
        t={t}
        setBusy={setBusy}
        onOk={() => {
          close();
          onOk();
        }}
        onCancel={() => close()}
      />
    ),
  });
}
