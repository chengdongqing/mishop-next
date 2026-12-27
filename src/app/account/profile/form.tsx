"use client";
import { useShopT } from "@/i18n/shop/client";

import Button from "@/components/ui/button";
import FormErrorTips from "@/components/ui/form-error-tips";
import ImageCropper from "@/components/ui/image-cropper";
import Input from "@/components/ui/input";
import shopDialog from "@/components/ui/shop-dialog";
import Radio from "@/components/ui/radio";
import { useUserInfo } from "@/contexts/user-info-context";
import { GenderType } from "@/enums/user";
import useSetState from "@/hooks/useSetState";
import { uploadAvatar } from "@/services/avatar-upload";
import { modifyProfile } from "@/services/users";
import { ChevronRightIcon } from "@heroicons/react/16/solid";
import UserAvatar from "@/components/ui/user-avatar";
import { PropsWithChildren, ReactNode, useActionState, useState } from "react";

export default function ProfileForm() {
  const t = useShopT();
  const userInfo = useUserInfo()!;
  const [isEdit, setIsEdit] = useState(false);

  const avatar = (src: string) => (
    <UserAvatar src={src} alt={t("shopHome.userAvatar")} size={60} className="size-[60px]" />
  );
  const btnClass = "w-full max-w-[358px]";

  const [state, formAction, isPending] = useActionState(
    async (prev: Parameters<typeof modifyProfile>[0], data: FormData) => {
      const result = await modifyProfile(prev, data);
      if (result.success) setIsEdit(false);
      return result;
    },
    {},
  );
  const { errors } = state;

  const [profile, setProfile] = useSetState({
    name: userInfo.name,
    gender: userInfo.gender,
    avatarUrl: userInfo.avatarUrl,
  });

  return (
    <form action={formAction}>
      <FormItem label={t("shopHome.avatar")}>
        {!isEdit ? (
          avatar(userInfo.avatarUrl)
        ) : (
          <EditableAvatar
            value={profile.avatarUrl}
            avatar={avatar(profile.avatarUrl)}
            onChange={(value) => setProfile({ avatarUrl: value })}
          />
        )}
      </FormItem>
      <div className="mx-5 sm:ms-[160px]">
        <FormErrorTips
          id="avatar-error"
          errors={errors?.avatarUrl?.map(() => t("shopHome.avatarInvalidReference"))}
        />
      </div>
      <FormItem label={t("shopHome.nickname")}>
        {!isEdit ? (
          userInfo.name
        ) : (
          <Input
            name={"name"}
            aria-label={t("shopHome.nickname")}
            value={profile.name}
            required
            error={!!errors?.name?.length}
            aria-describedby="name-error"
            onChange={(value) => setProfile({ name: value })}
          />
        )}
      </FormItem>
      <div className="mx-5 sm:ms-[160px]">
        <FormErrorTips id={"name-error"} errors={errors?.name} />
      </div>
      <FormItem label={t("shopHome.gender")}>
        {!isEdit ? (
          t(
            userInfo.gender === GenderType.MALE
              ? "shopHome.male"
              : userInfo.gender === GenderType.FEMALE
                ? "shopHome.female"
                : "shopHome.unknownGender",
          )
        ) : (
          <GenderRadioGroup value={profile.gender} onChange={(gender) => setProfile({ gender })} />
        )}
      </FormItem>
      <div className="mx-5 sm:ms-[160px]">
        <FormErrorTips id="gender-error" errors={errors?.gender} />
      </div>
      {state.message && (
        <p role="alert" className="mx-5 sm:ms-[160px]">
          {state.message}
        </p>
      )}
      <FormItem label={t("shopHome.xiaomiID")}>{userInfo.id}</FormItem>
      <FormItem label={t("shopHome.countryRegion")}>{t("shopHome.china")}</FormItem>
      <FormItem>
        {isEdit ? (
          <Button
            type="submit"
            size="large"
            storefrontStyle
            loading={isPending}
            className={btnClass}
            data-profile-action
          >
            {t("shopHome.save")}
          </Button>
        ) : (
          <Button
            size="large"
            storefrontStyle
            className={btnClass}
            data-profile-action
            onClick={(e) => {
              e.preventDefault();

              setIsEdit(true);
            }}
          >
            {t("shopHome.edit")}
          </Button>
        )}
      </FormItem>
    </form>
  );
}

function EditableAvatar({
  value,
  avatar,
  onChange,
}: {
  value: string;
  avatar: ReactNode;
  onChange: (value: string) => void;
}) {
  const t = useShopT();
  return (
    <>
      <input type="hidden" name="avatarUrl" value={value} />
      <button
        type="button"
        aria-label={t("shopHome.changeAvatar")}
        aria-describedby="avatar-error"
        className={"flex w-full cursor-pointer items-center justify-between"}
        onClick={() =>
          openImageCropper(async (file) => {
            try {
              const res = await uploadAvatar(file);
              if (res.ok) onChange(res.data);
              else
                shopDialog.alert(
                  t(
                    res.error === "avatar_auth_required"
                      ? "shopHome.avatarAuthRequired"
                      : res.error === "avatar_invalid_image"
                        ? "shopHome.avatarInvalidImage"
                        : "shopHome.avatarUploadFailed",
                  ),
                );
            } catch {
              shopDialog.alert(t("shopHome.avatarUploadFailed"));
            }
          }, t)
        }
      >
        {avatar}
        <ChevronRightIcon aria-hidden="true" className={"w-7 text-[silver] rtl:rotate-180"} />
      </button>
    </>
  );
}

function GenderRadioGroup({
  value,
  onChange,
}: {
  value: GenderType | null | undefined;
  onChange: (gender: GenderType) => void;
}) {
  const t = useShopT();
  return (
    <div
      role="group"
      aria-label={t("shopHome.gender")}
      aria-describedby="gender-error"
      className={"flex gap-x-6"}
    >
      <Radio
        name={"gender"}
        value={GenderType.MALE}
        checked={value === GenderType.MALE}
        onClick={() => {
          onChange(GenderType.MALE);
        }}
      >
        {t("shopHome.male")}
      </Radio>
      <Radio
        name={"gender"}
        value={GenderType.FEMALE}
        checked={value === GenderType.FEMALE}
        onClick={() => {
          onChange(GenderType.FEMALE);
        }}
      >
        {t("shopHome.female")}
      </Radio>
    </div>
  );
}

function FormItem({ children, label }: PropsWithChildren<{ label?: string }>) {
  return (
    <div className="mx-5 my-4 flex min-h-20 flex-col justify-center gap-2 text-base sm:flex-row sm:items-center sm:justify-start sm:gap-5">
      <h4
        className={
          label ? "shrink-0 sm:w-[120px] sm:text-end" : "hidden shrink-0 sm:block sm:w-[120px]"
        }
      >
        {label}
      </h4>
      <div className="w-full min-w-0 sm:max-w-[358px]">{children}</div>
    </div>
  );
}

function openImageCropper(
  onChange: (file: File) => void,
  t: ReturnType<typeof import("@/i18n/shop/messages").createShopT>,
) {
  const close = shopDialog.open({
    width: 450,
    footer: null,
    content: (
      <ImageCropper
        t={t}
        onChange={(value) => {
          onChange(value);
          close();
        }}
      />
    ),
  });
}
