import { useAdminT } from "@/i18n/admin/client";
import { ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { PlusOutlined } from "@ant-design/icons";
import { Button, ColorPicker, Input, Space } from "antd";
import { FormEvent, useState, useTransition } from "react";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.COLOR, categoryId);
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
      title={t("nativeLibrary.colors")}
      extra={<CreateForm categoryId={categoryId} onChange={refresh} />}
      options={options}
      loading={loading}
      initialLoading={loading && data === undefined}
      renderItem={(item, index) => (
        <ColorOptionItem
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
  const [color, setColor] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (isPending) return;

    startTransition(async () => {
      try {
        await createResourceRelation({
          relation_id: categoryId!,
          type: ResourceType.COLOR,
          name,
          color,
        });

        resetForm();
        onChange();
      } catch (e) {
        console.error(t("nativeLibrary.createFailed"), e);
      }
    });
  }

  function resetForm() {
    setName("");
    setColor("");
  }

  return (
    <form className={"mb-4 flex flex-wrap items-center gap-2"} onSubmit={handleCreate}>
      <div className="min-w-0 flex-[1_1_130px]">
        <Input
          required
          value={name}
          size={"middle"}
          placeholder={t("nativeLibrary.enterName")}
          onChange={(e) => setName(e.target.value)}
          suffix={
            <ColorPicker
              allowClear
              value={color || null}
              onChange={(color) => {
                const value = color.cleared ? "" : color.toHexString();
                setColor(value);
                setName(value);
              }}
            >
              <button
                type="button"
                aria-label={t("nativeLibrary.colors")}
                className={
                  "h-8 w-8 cursor-pointer rounded-md border-1 border-[#d6d6d6] bg-[url('/pod-assets/transparent.png')] bg-repeat"
                }
              >
                <div
                  className={"h-full w-full"}
                  style={{
                    backgroundColor: color,
                  }}
                />
              </button>
            </ColorPicker>
          }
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

function ColorOptionItem({
  option,
  onRemove,
  onChange,
}: {
  option: IResource;
  onRemove: () => void;
  onChange: (newValues: IResource) => void;
}) {
  return (
    <OptionItem option={option} onRemove={onRemove}>
      <div className="flex w-full pr-10 pl-2">
        <Space orientation={"vertical"} className={"overflow-hidden"}>
          <OptionItem.Name option={option} onChange={onChange} />
          <OptionItem.Color option={option} onChange={onChange} />
        </Space>
      </div>
    </OptionItem>
  );
}
