import { useAdminT } from "@/i18n/admin/client";
import { uploadFile } from "@pod/services/common";
import { AcceptedImageFormats } from "@pod/utils/file";
import { CloseOutlined, CloudUploadOutlined } from "@ant-design/icons";
import { Button, Input, Space, Tooltip, Upload } from "antd";
import { SizeType } from "antd/lib/config-provider/SizeContext";
import { useState } from "react";

export function UploadInput({
  value,
  placeholder,
  size,
  hint,
  onChange,
}: {
  value?: string;
  placeholder?: string;
  size?: SizeType;
  hint?: string;
  onChange?(fullUrl?: string, url?: string): void;
}) {
  const t = useAdminT();
  const [uploading, setUploading] = useState(false);

  return (
    <>
      <Space.Compact style={{ width: "100%" }}>
        <Input
          size={size}
          value={value}
          placeholder={placeholder ?? t("nativeLibrary.uploadImageHint")}
          onChange={(e) => {
            onChange?.(e.target.value);
          }}
        />
        <Upload
          showUploadList={false}
          accept={AcceptedImageFormats}
          beforeUpload={(file) => {
            setUploading(true);
            uploadFile(file)
              .then(({ data }) => {
                if (data) {
                  onChange?.(data.fullurl, data.url);
                }
              })
              .finally(() => {
                setUploading(false);
              });
            return false;
          }}
        >
          <Tooltip
            title={hint ?? t("catalog.detailImageHint")}
            trigger={["hover", "focus"]}
            mouseEnterDelay={0.1}
          >
            <Button
              size={size}
              loading={uploading}
              aria-description={hint ?? t("catalog.detailImageHint")}
            >
              <CloudUploadOutlined />
              {t("nativeLibrary.upload")}
            </Button>
          </Tooltip>
        </Upload>
      </Space.Compact>
      {value && (
        <div
          className="relative mt-[10px] h-[140px] bg-[#f8f9fa] bg-contain bg-center bg-no-repeat"
          style={{
            backgroundImage: `url(${value})`,
          }}
        >
          <div
            className="absolute! end-0 top-0 w-[20px] cursor-pointer bg-[#dc3545] text-center text-[12px] leading-[20px] text-white"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.click();
              }
            }}
            onClick={() => {
              onChange?.(undefined);
            }}
          >
            <CloseOutlined />
          </div>
        </div>
      )}
    </>
  );
}
