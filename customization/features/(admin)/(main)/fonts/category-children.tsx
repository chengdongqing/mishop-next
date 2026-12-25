import { useAdminT } from "@/i18n/admin/client";
import { LazyContainer, ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import FontModal from "@pod/features/(admin)/(main)/fonts/font-modal";
import { IResource } from "@pod/types/resource";
import { MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { useToggle } from "ahooks";
import { Button, Dropdown } from "antd";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.FONT, categoryId);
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
      title={t("nativeLibrary.fonts")}
      options={options}
      loading={loading}
      listHeight={"calc(100vh - 340px)"}
      extra={<CreateForm categoryId={categoryId} options={options} onChange={refresh} />}
      renderItem={(item, index) => (
        <FontOptionItem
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

function CreateForm({
  categoryId,
  options,
  onChange,
}: {
  categoryId: number;
  options: IResource[];
  onChange: () => void;
}) {
  const t = useAdminT();
  const [modalOpen, { toggle: toggleOpen }] = useToggle();

  return (
    <div>
      <Button
        ghost
        size={"middle"}
        type={"primary"}
        icon={<PlusOutlined />}
        style={{ marginBottom: "24px" }}
        onClick={toggleOpen}
      >
        {t("nativeLibrary.add")}
      </Button>

      <LazyContainer open={modalOpen}>
        <FontModal
          categoryId={categoryId}
          options={options}
          onClose={() => {
            toggleOpen();
            onChange();
          }}
        />
      </LazyContainer>
    </div>
  );
}

function FontOptionItem({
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
        <div className={"flex w-full justify-between space-x-8 pr-10 pl-2"}>
          <div className={"flex items-center overflow-hidden"}>
            <OptionItem.Name option={option} onChange={onChange} />
          </div>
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
