import { useAdminT } from "@/i18n/admin/client";
import { ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation, modifyRelationResource } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { CheckOutlined, CloseOutlined, MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown, Input, Popover, Space } from "antd";
import { FormEvent, useState, useTransition } from "react";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.MAP, categoryId);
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
    <>
      <ResourceChildrenPanel
        title={t("nativeLibrary.mapStyles")}
        extra={<CreateForm categoryId={categoryId} onChange={refresh} />}
        options={options}
        loading={loading}
        listHeight={"calc(100vh - 330px)"}
        renderItem={(item, index) => (
          <MapStyleItem
            key={item.id}
            option={item}
            onRemove={refresh}
            onChange={(newValues) => {
              handleChange(index, newValues);
            }}
          />
        )}
        onChange={(newOptions) => {
          mutate({
            rows: newOptions,
            total: data?.total || 0,
          });
        }}
      />
    </>
  );
}

function CreateForm({ categoryId, onChange }: { categoryId: number; onChange: () => void }) {
  const t = useAdminT();
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      try {
        await createResourceRelation({
          relation_id: categoryId!,
          type: ResourceType.MAP,
          name,
        });
        onChange();
        setName("");
      } catch (e) {
        console.error(t("nativeLibrary.createFailed"), e);
      }
    });
  }

  return (
    <form className={"mb-8 flex align-middle"} onSubmit={handleCreate}>
      <div style={{ flex: "0 0 60%", marginRight: "10px" }}>
        <Input
          required
          value={name}
          size={"middle"}
          placeholder={t("nativeLibrary.enterName")}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button
        ghost
        size={"middle"}
        type={"primary"}
        htmlType="submit"
        icon={<PlusOutlined />}
        loading={isPending}
      >
        {t("nativeLibrary.add")}
      </Button>
    </form>
  );
}

function MapStyleItem({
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
        <div className="flex w-full justify-between space-x-8 pr-10 pl-2">
          <Space direction={"vertical"} className={"overflow-hidden"}>
            <OptionItem.Name option={option} onChange={onChange} />
            <StyleURL option={option} onChange={onChange} />
          </Space>
          <OptionItem.ThumbnailImage
            key={option.thumb_image_url}
            alsoImageUrl
            option={option}
            onChange={onChange}
          />
        </div>
      </OptionItem>

      <Dropdown
        menu={{
          items: [
            {
              key: "1",
              label: t("nativeLibrary.previewImage"),
              disabled: !option.image_url,
              onClick() {
                window.open(option.image_url);
              },
            },
          ],
        }}
      >
        <button className="!absolute right-0 bottom-0 cursor-pointer p-2">
          <MoreOutlined />
        </button>
      </Dropdown>
    </div>
  );
}

function StyleURL({
  option,
  onChange,
}: {
  option: IResource;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  const styleURL = option.map_style_url;
  const [isOpen, setIsOpen] = useState(false);
  const [currentURL, setCurrentURL] = useState(styleURL);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      try {
        await modifyRelationResource({
          ...option,
          order: undefined,
          map_style_url: currentURL,
        });

        setIsOpen(false);
        onChange({
          ...option,
          map_style_url: currentURL,
        });
      } catch (e) {
        console.error(t("nativeLibrary.mapPathFailed"), e);
      }
    });
  }

  const editForm = (
    <form onSubmit={handleSubmit}>
      <Space direction={"vertical"}>
        <Input.TextArea
          required
          value={currentURL}
          placeholder={"mapbox://"}
          autoSize={{ minRows: 2 }}
          style={{ width: "200px" }}
          onChange={(e) => setCurrentURL(e.target.value)}
        />
        <Space>
          <Button
            size={"middle"}
            type={"primary"}
            htmlType={"submit"}
            loading={isPending}
            icon={<CheckOutlined />}
          />
          <Button
            size={"middle"}
            disabled={isPending}
            icon={<CloseOutlined />}
            onClick={() => setIsOpen(false)}
          />
        </Space>
      </Space>
    </form>
  );

  return (
    <div className="flex overflow-hidden">
      <Popover open={isOpen} trigger={"click"} onOpenChange={setIsOpen} content={editForm}>
        <div
          className="z-1 min-h-[16px] min-w-[16px] cursor-pointer border-b-[1px] border-dashed border-[var(--pod-admin-action-text)] leading-[1.2] text-ellipsis text-[var(--pod-admin-action-text)]"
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
            setCurrentURL(styleURL);
            setIsOpen(true);
          }}
        >
          {styleURL || t("nativeLibrary.enterMapPath")}
        </div>
      </Popover>
    </div>
  );
}
