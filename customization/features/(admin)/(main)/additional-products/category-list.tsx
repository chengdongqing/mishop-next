import { useAdminT } from "@/i18n/admin/client";
import { cloneAdditionalCategory, deleteAdditionalCategory } from "@pod/services/additionalProduct";
import { SimpleResourceCategory } from "@pod/types/resource";
import { CopyOutlined, DeleteOutlined, SearchOutlined } from "@ant-design/icons";
import { useSize } from "ahooks";
import { App, Input, Pagination, Row, Space } from "antd";
import classNames from "classnames";
import styles from "./styles.module.css";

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

  const containerSize = useSize(document.body);

  return (
    <div className={styles.category_bar}>
      <Input
        allowClear
        size={"large"}
        placeholder={t("nativeLibrary.enter")}
        suffix={<SearchOutlined />}
        onChange={(e) => {
          onSearch(e.target.value);
        }}
      />
      <div className={styles.category_list}>
        {!categories.length ? (
          <Row justify={"center"} style={{ marginTop: "40px" }}>
            {t("common.empty")}
          </Row>
        ) : (
          <>
            <div
              style={{
                height: containerSize?.height ? containerSize.height - 268 : 0,
                overflow: "auto",
              }}
            >
              {categories.map((item) => (
                <div
                  key={item.id}
                  className={classNames(
                    styles.category_item,
                    item.id === selectedId && styles.active,
                  )}
                >
                  <div
                    className={classNames(styles.name, "text-ellipsis")}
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
                    style={{ maxWidth: "300px" }}
                  >
                    {item.name}
                  </div>
                  <Space className={styles.action}>
                    <DeleteOutlined
                      title={t("common.delete")}
                      onClick={() => handleDelete(item.id)}
                    />
                    <CopyOutlined
                      title={t("nativeLibrary.copy")}
                      onClick={() => handleClone(item.id)}
                    />
                  </Space>
                </div>
              ))}
            </div>
            <Row justify={"center"} style={{ padding: "10px 0" }}>
              <Pagination size="small" {...pagination} showTotal={undefined} />
            </Row>
          </>
        )}
      </div>
    </div>
  );
}
