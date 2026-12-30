import { useAdminT } from "@/i18n/admin/client";
import { ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation, modifyRelationResource, uploadFile } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { AcceptedImageFormats } from "@pod/utils/file";
import { CloudUploadOutlined, MoreOutlined } from "@ant-design/icons";
import { Dropdown, Popconfirm, Spin, Tooltip, Typography, Upload } from "antd";
import { useState, useTransition } from "react";
import styles from "./styles.module.css";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.IMAGE, categoryId);
  const options = data?.rows || [];

  function handleChange(index: number, newValues: IResource) {
    options[index] = newValues;
    mutate({
      rows: Array.from(options),
      total: data?.total || 0,
    });
  }

  if (!categoryId) {
    return null;
  }

  return (
    <ResourceChildrenPanel
      title={t("nativeLibrary.cliparts")}
      extra={<UploadCard categoryId={categoryId} onChange={refresh} />}
      options={options}
      loading={loading}
      renderItem={(item, index) => {
        return (
          <ClipartOptionItem
            key={item.id}
            option={item}
            onRemove={refresh}
            onChange={(newValues) => {
              handleChange(index, newValues);
            }}
          />
        );
      }}
      onChange={(newOptions) => {
        mutate({
          rows: newOptions,
          total: data?.total || 0,
        });
      }}
    />
  );
}

function UploadCard({ categoryId, onChange }: { categoryId: number; onChange: () => void }) {
  const t = useAdminT();
  const [isPending, startTransition] = useTransition();

  function handleUpload(file: File) {
    startTransition(async () => {
      try {
        const res = (await uploadFile(file, file.name).catch(() => null))?.data;
        if (res) {
          await createResourceRelation({
            relation_id: categoryId!,
            type: ResourceType.IMAGE,
            origin_image: res.url,
            name: res.name,
          });
          onChange();
        }
      } catch (e) {
        console.error(e);
      }
    });
    return false;
  }

  return (
    <Spin spinning={isPending}>
      <Tooltip
        title={t("catalog.detailImageHint")}
        trigger={["hover", "focus"]}
        mouseEnterDelay={0.1}
      >
        <div aria-description={t("catalog.detailImageHint")}>
          <Upload.Dragger
            multiple
            showUploadList={false}
            accept={AcceptedImageFormats}
            beforeUpload={handleUpload}
            className={styles.uploadCard}
          >
            <p style={{ fontSize: "60px", color: "gray" }}>
              <CloudUploadOutlined />
            </p>
            <p>
              {t("nativeLibrary.uploadDrop")}{" "}
              <Typography.Link>{t("nativeLibrary.clickUpload")}</Typography.Link>
            </p>
          </Upload.Dragger>
        </div>
      </Tooltip>
    </Spin>
  );
}

function ClipartOptionItem({
  option,
  onRemove,
  onChange,
}: {
  option: IResource;
  onRemove: () => void;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  return (
    <div>
      <OptionItem option={option} onRemove={onRemove}>
        <div className="z-1 flex gap-x-3">
          <OriginalImage option={option} onChange={onChange} />
          <OptionItem.ThumbnailImage option={option} onChange={onChange} />
        </div>
        <div className="mx-4 flex-1 space-y-3 overflow-hidden pr-4 pl-2">
          <OptionItem.Name option={option} onChange={onChange} />
          <OptionItem.Color option={option} onChange={onChange} />
        </div>
      </OptionItem>

      <Dropdown
        menu={{
          items: [
            {
              key: "1",
              label: t("nativeLibrary.viewThumbnail"),
              disabled: !option.thumb_image_url,
              onClick() {
                window.open(option.thumb_image_url);
              },
            },
            {
              key: "2",
              label: t("nativeLibrary.viewOriginal"),
              disabled: !option.image_url,
              onClick() {
                window.open(option.image_url);
              },
            },
          ],
        }}
      >
        <button className="!absolute end-0 bottom-0 cursor-pointer p-2">
          <MoreOutlined />
        </button>
      </Dropdown>
    </div>
  );
}

function OriginalImage({
  option,
  onChange,
}: {
  option: IResource;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  const [imgUrl, setImgUrl] = useState(option.image_url);

  async function handleRemove() {
    await modifyRelationResource({
      ...option,
      order: undefined,
      origin_image: "",
    });

    setImgUrl("");
    onChange({
      ...option,
      image_url: "",
      origin_image: "",
    });
  }

  return (
    <Tooltip title={t("nativeLibrary.original")}>
      <div className="group/clipart-original relative size-[55px] overflow-hidden rounded-[7px] bg-[url(/pod-assets/transparent.png)] bg-repeat">
        {imgUrl && (
          <>
            <img
              src={imgUrl}
              alt={t("nativeLibrary.original")}
              className={"h-full w-full object-scale-down"}
            />
            <Popconfirm title={t("nativeLibrary.deleteOriginalAsk")} onConfirm={handleRemove}>
              <button
                type="button"
                className="absolute! inset-0 flex size-full cursor-pointer items-center justify-center bg-black/70 p-[10px] text-center text-[12px] text-white opacity-0 group-hover/clipart-original:opacity-100 group-focus-within/clipart-original:opacity-100 [@media(hover:none)]:opacity-100"
              >
                {t("common.delete")}
              </button>
            </Popconfirm>
          </>
        )}
      </div>
    </Tooltip>
  );
}
