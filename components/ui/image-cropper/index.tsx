import { createShopT } from "@/i18n/shop/messages";
import React, { useState } from "react";
import CropPanel from "./crop-panel";
import UploadPanel from "./upload-panel";

export default function ImageCropper({
  onChange,
  t = createShopT("zh-CN"),
}: {
  onChange: (file: File) => void;
  t?: ReturnType<typeof createShopT>;
}) {
  const [file, setFile] = useState<File | null>(null);

  return (
    <div className={"p-[20_25]"}>
      <h4 className={"mb-[30] text-center text-lg"}>{t("shopHome.setAvatar")}</h4>
      {file ? (
        <CropPanel t={t} file={file} onReset={() => setFile(null)} onChange={onChange} />
      ) : (
        <UploadPanel t={t} onChange={setFile} />
      )}
    </div>
  );
}
