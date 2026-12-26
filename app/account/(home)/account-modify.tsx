import { createShopT } from "@/i18n/shop/messages";
type ShopT = ReturnType<typeof createShopT>;
import { Button } from "antd";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import shopDialog from "@/components/ui/shop-dialog";
import VerificationCodeInput from "@/components/ui/verification-code-input";
import { checkAccountBeforeModify, modifyAccount } from "@/services/users";
import { sendEmailVerificationCode, sendSmsVerificationCode } from "@/services/verification-code";
import { useActionState, useEffect, useRef, useState } from "react";
import Steps from "./steps";

import type { AccountTypes } from "@/modules/auth/schemas";

function AccountModify({
  type,
  onOk,
  t,
  setBusy,
}: {
  type: AccountTypes;
  onOk(): void;
  t: ShopT;
  setBusy: (busy: boolean) => void;
}) {
  const title = type === "phoneNumber" ? t("shopHome.phone") : t("shopHome.email");
  const [step, setStep] = useState(1);
  const [account, setAccount] = useState("");

  return (
    <div className={"p-[20_25]"}>
      <h3 className={"text-center text-lg leading-[40px]"}>
        {t(type === "phoneNumber" ? "shopHome.linkSecurityPhone" : "shopHome.linkSecurityEmail")}
      </h3>
      <Steps
        value={step}
        options={[
          t(type === "phoneNumber" ? "shopHome.enterNewPhone" : "shopHome.enterNewEmail"),
          t(type === "phoneNumber" ? "shopHome.verifyNewPhone" : "shopHome.verifyNewEmail"),
        ]}
      />
      {step === 1 ? (
        <Step1
          t={t}
          setBusy={setBusy}
          type={type}
          title={title}
          onNext={(account) => {
            setAccount(account);
            setStep(2);
          }}
        />
      ) : (
        <Step2 t={t} setBusy={setBusy} type={type} account={account} onOk={onOk} />
      )}
    </div>
  );
}

function Step1({
  type,
  title,
  onNext,
  t,
  setBusy,
}: {
  type: AccountTypes;
  title: string;
  onNext: (phone: string) => void;
  t: ShopT;
  setBusy: (busy: boolean) => void;
}) {
  const [{ message, success }, formAction, isPending] = useActionState(
    checkAccountBeforeModify,
    {},
  );
  const account = useRef("");

  useEffect(() => {
    setBusy(isPending);
    return () => setBusy(false);
  }, [isPending, setBusy]);

  useEffect(() => {
    if (success) {
      onNext(account.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);

  return (
    <form action={formAction}>
      <input type={"hidden"} name={"type"} value={type} />
      <Input
        placeholder={title}
        onChange={(value) => (account.current = value)}
        name={"account"}
        required
        error={!!message}
        aria-describedby="account-error"
      />
      <FormErrorTips
        id={"account-error"}
        errors={message ? [message] : undefined}
        className={"mt-2"}
      />
      <Button
        htmlType="submit"
        type="primary"
        size="large"
        loading={isPending}
        block
        className="mt-6"
      >
        {t("shopHome.nextStep")}
      </Button>
    </form>
  );
}

function Step2({
  type,
  account,
  onOk,
  t,
  setBusy,
}: {
  type: AccountTypes;
  account: string;
  onOk: () => void;
  t: ShopT;
  setBusy: (busy: boolean) => void;
}) {
  const [{ message, success }, formAction, isPending] = useActionState(modifyAccount, {});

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
    <form action={formAction}>
      <input type={"hidden"} name={"type"} value={type} />
      <input type={"hidden"} name={"account"} value={account} />
      <VerificationCodeInput
        t={t}
        name={"verificationCode"}
        required
        error={!!message}
        aria-describedby="verification-code-error"
        onSend={async () => {
          const res = await (
            type === "phoneNumber" ? sendSmsVerificationCode : sendEmailVerificationCode
          )(account, "change");
          if (!res.success) {
            throw new Error(res.message);
          }
        }}
      />
      <FormErrorTips
        id={"verification-code-error"}
        errors={message ? [message] : undefined}
        className={"mt-2"}
      />
      <Button
        htmlType="submit"
        type="primary"
        size="large"
        loading={isPending}
        block
        className="mt-6"
      >
        {t("shopHome.confirm")}
      </Button>
    </form>
  );
}

export default function openAccountModifyPopup(
  type: AccountTypes,
  onOk: () => void,
  t: ShopT = createShopT("zh-CN"),
) {
  shopDialog.open({
    footer: null,
    width: 450,
    content: (close, setBusy) => (
      <AccountModify
        t={t}
        setBusy={setBusy}
        type={type}
        onOk={() => {
          close();
          onOk();
        }}
      />
    ),
  });
}
