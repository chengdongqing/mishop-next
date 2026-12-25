import { useAdminT } from "@/i18n/admin/client";
import { uploadFile } from "@pod/services/common";
import { AcceptedImageFormats } from "@pod/utils/file";
import { CloseOutlined, CloudUploadOutlined } from "@ant-design/icons";
import { Button, Input, Space, Upload } from "antd";
import { SizeType } from "antd/lib/config-provider/SizeContext";
import { useState } from "react";
import styles from "./UploadInput.module.css";

export function UploadInput({
  value,
  placeholder,
  size,
  onChange,
}: {
  value?: string;
  placeholder?: string;
  size?: SizeType;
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
          <Button size={size} loading={uploading}>
            <CloudUploadOutlined />
            {t("nativeLibrary.upload")}
          </Button>
        </Upload>
      </Space.Compact>
      {value && (
        <div
          className={styles.image_wrapper}
          style={{
            backgroundImage: `url(${value})`,
          }}
        >
          <div
            className={styles.btn_remove}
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
