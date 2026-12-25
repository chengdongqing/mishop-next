import { useAdminT } from "@/i18n/admin/client";
import { ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown, Input, Space } from "antd";
import { FormEvent, useState, useTransition } from "react";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.ADDITION, categoryId);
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
      title={t("nativeLibrary.additionalOptions")}
      extra={<CreateForm categoryId={categoryId} onChange={refresh} />}
      options={options}
      loading={loading}
      listHeight={"calc(100vh - 330px)"}
      renderItem={(item, index) => (
        <AdditionalOptionItem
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
          type: ResourceType.ADDITION,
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

function AdditionalOptionItem({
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
            <OptionItem.Color option={option} onChange={onChange} />
          </Space>
          <OptionItem.ThumbnailImage option={option} onChange={onChange} />
        </div>
      </OptionItem>

      <Dropdown
        menu={{
          items: [
            {
              key: "1",
              label: t("nativeLibrary.previewImage"),
              disabled: !option.thumb_image_url,
              onClick() {
                window.open(option.thumb_image_url);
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
