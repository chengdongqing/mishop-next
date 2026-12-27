import { createShopT } from "@/i18n/shop/messages";
import toast from "@/components/ui/toast";
import React from "react";

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxSize = 5 * 1024 * 1024;

export default function UploadPanel({
  onChange,
  t = createShopT("zh-CN"),
}: {
  onChange: (value: File) => void;
  t?: ReturnType<typeof createShopT>;
}) {
  function handleFile(file: File) {
    // 校验格式
    if (!allowedTypes.includes(file.type)) {
      toast.warning(t("shopHome.avatarFormats"));
      return;
    }

    // 校验大小
    if (file.size > maxSize) {
      toast.warning(t("shopHome.avatarSize"));
      return;
    }

    onChange(file);
  }

  return (
    <div className="min-h-[180px]">
      <label className="relative block">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={t("shopHome.uploadAvatar")}
          className={"peer absolute inset-0 z-1 h-full w-full cursor-pointer opacity-0"}
          onChange={(e) => {
            const { files } = e.target;
            if (files && files.length) {
              handleFile(files[0]);
            }
          }}
        />
        <span
          data-avatar-upload-action
          className="flex h-[60px] w-full items-center justify-center rounded-sm bg-[var(--action-bg)] text-lg text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--color-focus)]"
        >
          {t("shopHome.uploadAvatar")}
        </span>
      </label>
      <p className={"mt-5 text-base"}>{t("shopHome.avatarInstructions")}</p>
    </div>
  );
}
