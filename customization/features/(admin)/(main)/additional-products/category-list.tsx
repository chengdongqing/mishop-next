import { useAdminT } from "@/i18n/admin/client";
import { cloneAdditionalCategory, deleteAdditionalCategory } from "@pod/services/additionalProduct";
import { SimpleResourceCategory } from "@pod/types/resource";
import { App } from "antd";
import ResourceCategoryList from "@pod/components/ResourceCategoryList";

export default function CategoryList({
  categories,
  selectedId,
  pagination,
  onSearch,
  onSelect,
  onChange,
}: {
  categories: SimpleResourceCategory[];
  selectedId: number | null;
  pagination: {
    onChange: (current: number, pageSize: number) => void;
    pageSize?: number;
    total?: number;
    current?: number;
  };
  onSearch: (value: string) => void;
  onSelect: (id: number | null) => void;
  onChange(): void;
}) {
  const t = useAdminT();
  const { modal, notification } = App.useApp();

  /**
   * 处理删除
   */
  function handleDelete(id: number) {
    modal.confirm({
      title: t("nativeLibrary.deleteConfirm"),
      onOk() {
        return deleteAdditionalCategory(id)
          .then((res) => {
            if (res.data) {
              notification.success({
                message: t("nativeLibrary.success"),
                description: t("nativeLibrary.deleted"),
              });

              if (id === selectedId) {
                onSelect(null);
              }
            }
          })
          .then(onChange);
      },
    });
  }

  /**
   * 处理复制
   */
  function handleClone(id: number) {
    cloneAdditionalCategory(id).then((res) => {
      if (res.data) {
        notification.success({
          message: t("nativeLibrary.success"),
          description: t("nativeLibrary.copied"),
        });
        onChange();
      }
    });
  }

  return (
    <ResourceCategoryList
      categories={categories}
      selectedId={selectedId}
      pagination={pagination}
      onSearch={onSearch}
      onSelect={onSelect}
      onDelete={handleDelete}
      onClone={handleClone}
    />
  );
}
