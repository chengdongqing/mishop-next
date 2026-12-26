import { useAdminT } from "@/i18n/admin/client";
import { cloneMulticolorCategory, deleteMulticolorCategory } from "@pod/services/multicolor";
import { SimpleResourceCategory } from "@pod/types/resource";
import { CopyOutlined, DeleteOutlined, SearchOutlined } from "@ant-design/icons";
import { App, Input, Row, Space } from "antd";
import classNames from "classnames";
import { useMemo, useState } from "react";
import styles from "./styles.module.css";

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
    return result.sort((a, b) => b.id - a.id);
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
    <div className={styles.category_bar} data-resource-pane="categories">
      <Input
        allowClear
        size={"large"}
        placeholder={t("nativeLibrary.enter")}
        suffix={<SearchOutlined />}
        onChange={(e) => {
          setKeyword(e.target.value);
        }}
      />
      <div className={styles.category_list} data-resource-category-scroll>
        {filteredCategories.map((item) => (
          <div
            key={item.id}
            className={classNames(styles.category_item, item.id === selectedId && styles.active)}
          >
            <div
              className={classNames(styles.name, "text-ellipsis")}
              title={item.name}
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
                onSelect(item.id);
              }}
            >
              {item.name}
            </div>
            <Space className={styles.action}>
              <DeleteOutlined title={t("common.delete")} onClick={() => handleDelete(item.id)} />
              <CopyOutlined title={t("nativeLibrary.copy")} onClick={() => handleClone(item.id)} />
            </Space>
          </div>
        ))}

        {!filteredCategories.length && (
          <Row justify={"center"} style={{ marginTop: "40px" }}>
            {t("common.empty")}
          </Row>
        )}
      </div>
    </div>
  );
}
