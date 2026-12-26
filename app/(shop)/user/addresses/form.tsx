import { createShopT } from "@/i18n/shop/messages";
type ShopT = ReturnType<typeof createShopT>;
import Button from "@/components/ui/button";
import FormErrorTips from "@/components/ui/form-error-tips";
import Input from "@/components/ui/input";
import { openShopFormModal } from "@/components/ui/shop-form-modal";
import Textarea from "@/components/ui/textarea";
import { submitShippingAddress } from "@/services/shipping-address";
import { ShippingAddress } from "@/types/user";
import { useActionState, useEffect } from "react";
import CityPicker from "./city-picker";
import AddressLabelField from "./address-label-field";

export function AddressForm({
  address,
  onOk,
  onCancel,
  onBusyChange,
  t,
}: {
  address?: ShippingAddress;
  onOk: () => void;
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
  t: ShopT;
}) {
  const [{ errors, success }, formAction, isPending] = useActionState(submitShippingAddress, {});

  useEffect(() => onBusyChange(isPending), [isPending, onBusyChange]);

  useEffect(() => {
    if (success) {
      setTimeout(onOk);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);

  return (
    <form action={formAction} className={"flex flex-col gap-y-5"}>
      <input type={"hidden"} name={"id"} value={address?.id} />
      <div className={"flex flex-col gap-3 sm:flex-row sm:gap-x-5"}>
        <div className={"flex-1"}>
          <Input
            placeholder={t("shopHome.name")}
            defaultValue={address?.recipientName}
            name={"recipientName"}
            required
            error={!!errors?.recipientName?.length}
            aria-describedby={"recipient-name-error"}
          />
          <FormErrorTips
            id={"recipient-name-error"}
            errors={errors?.recipientName}
            className={"mt-2"}
          />
        </div>
        <div className={"flex-1"}>
          <Input
            className={"flex-1"}
            placeholder={t("shopHome.phone")}
            defaultValue={address?.recipientPhone}
            name={"recipientPhone"}
            required
            error={!!errors?.recipientPhone?.length}
            aria-describedby={"recipient-phone-error"}
          />
          <FormErrorTips
            id={"recipient-phone-error"}
            errors={errors?.recipientPhone}
            className={"mt-2"}
          />
        </div>
      </div>
      <CityPicker
        t={t}
        placeholder={t("shopHome.city")}
        name={"city"}
        value={address?.city}
        required
        error={!!errors?.city?.length}
        aria-describedby={"city-error"}
      />
      <FormErrorTips id={"city-error"} errors={errors?.city} />
      <Textarea
        gray
        placeholder={t("shopHome.detailedAddress")}
        defaultValue={address?.address}
        name={"address"}
        required
        error={!!errors?.address?.length}
        aria-describedby={"address-error"}
        maxLength={50}
      />
      <FormErrorTips id={"address-error"} errors={errors?.address} />
      <AddressLabelField
        t={t}
        initialLabel={address?.label}
        disabled={isPending}
        error={!!errors?.label?.length}
      />
      <FormErrorTips id={"label-error"} errors={errors?.label} />
      <div
        className={
          "mt-4 flex flex-wrap justify-end gap-3 border-t border-[var(--color-border)] pt-4"
        }
      >
        <Button
          size="default"
          gray
          outlined
          className="min-w-[112px] w-auto px-5"
          disabled={isPending}
          onClick={onCancel}
        >
          {t("shopHome.cancel")}
        </Button>
        <Button
          type="submit"
          loading={isPending}
          size="default"
          className="min-w-[112px] w-auto px-5"
        >
          {t("shopHome.confirm")}
        </Button>
      </div>
    </form>
  );
}

export default function openAddressFormPopup(
  address?: ShippingAddress,
  t: ShopT = createShopT("zh-CN"),
) {
  openShopFormModal({
    title: t(address ? "shopHome.editShippingAddress" : "shopHome.addShippingAddress"),
    closeLabel: t("shopHome.close"),
    content: (close, setBusy) => (
      <AddressForm t={t} address={address} onOk={close} onCancel={close} onBusyChange={setBusy} />
    ),
  });
}
