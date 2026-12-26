import { useAdminT } from "@/i18n/admin/client";
import { cloneMulticolorCategory, deleteMulticolorCategory } from "@pod/services/multicolor";
import { SimpleResourceCategory } from "@pod/types/resource";
import { App } from "antd";
import { useMemo, useState } from "react";
import ResourceCategoryList from "@pod/components/ResourceCategoryList";

export default function CategoryList({
  categories,
  onChange,
  selectedId,
  onSelect,
}: {
  categories: SimpleResourceCategory[];
  onChange(): void;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
}) {
  const t = useAdminT();
  const [keyword, setKeyword] = useState<string | null>(null);

  const filteredCategories = useMemo(() => {
    let result = categories;
    if (keyword) {
      result = result.filter((category) => {
        return category.name.toLowerCase().includes(keyword.toLowerCase());
      });
    }

    // 按ID降序排列，新创建的类别显示在顶部
    return result.toSorted((a, b) => b.id - a.id);
  }, [categories, keyword, selectedId]);

  const { modal, notification } = App.useApp();

  /**
   * 处理删除
   */
  function handleDelete(id: number) {
    modal.confirm({
      title: t("nativeLibrary.deleteConfirm"),
      onOk() {
        return deleteMulticolorCategory(id)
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
    cloneMulticolorCategory(id).then((res) => {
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
      categories={filteredCategories}
      selectedId={selectedId}
      onSearch={setKeyword}
      onSelect={onSelect}
      onDelete={handleDelete}
      onClone={handleClone}
    />
  );
}
