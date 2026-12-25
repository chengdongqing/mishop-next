import { useAdminT } from "@/i18n/admin/client";
import { cloneClipartCategory, deleteClipartCategory } from "@pod/services/clipart";
import { IResourceCategory } from "@pod/types/resource";
import { filterTreeData } from "@pod/utils/tree";
import { CopyOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { useSize } from "ahooks";
import { App, ConfigProvider, Input, Pagination, Row, Space, Tree } from "antd";
import classNames from "classnames";
import { useDeferredValue, useMemo, useState } from "react";
import styles from "./styles.module.css";

export default function CategoryTree({
  categoryTree,
  selectedId,
  onSelect,
  onAdd,
  onChange,
  loadTreeNode,
  searchKeyword,
  pagination,
}: {
  categoryTree: IResourceCategory[];
  selectedId: number | null;
  onSelect(id: number | null): void;
  onAdd(id: number, pid: number): void;
  onChange(): void;
  loadTreeNode(
    id: number,
    data: NonNullable<
      Parameters<typeof import("@pod/services/clipart").fetchClipartCategoryTreeLazy>[1]
    >,
  ): Promise<void>;
  searchKeyword(keyword: string): void;
  pagination: {
    onChange: (page: number, limit: number) => void;
    defaultCurrent: number;
    showSizeChanger: boolean;
    pageSize: number;
    total: number;
  };
}) {
  const t = useAdminT();
  const [keyword, setKeyword] = useState<string | null>(null);
  const deferredKeyword = useDeferredValue(keyword);

  const filteredCategoryTree = useMemo(() => {
    if (deferredKeyword) {
      return filterTreeData(categoryTree, deferredKeyword);
    }
    return categoryTree;
  }, [categoryTree, deferredKeyword]);

  const { modal, notification } = App.useApp();

  /**
   * 处理删除
   */
  function handleDelete(id: number) {
    modal.confirm({
      title: t("nativeLibrary.deleteConfirm"),
      onOk() {
        return deleteClipartCategory(id)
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
    cloneClipartCategory(id).then((res) => {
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
          setKeyword(e.target.value);
          return searchKeyword(e.target.value);
        }}
      />
      <ConfigProvider
        theme={{
          components: {
            Tree: {
              titleHeight: 38,
            },
          },
        }}
      >
        <Tree
          blockNode
          virtual={false}
          height={containerSize?.height ? containerSize.height - 268 : 0}
          treeData={filteredCategoryTree}
          fieldNames={{ key: "id", title: "name" }}
          loadedKeys={[]}
          loadData={async (node) => {
            return loadTreeNode(node.key as number, { orderType: "asc" });
          }}
          titleRender={(node) => {
            const item = node as IResourceCategory;

            return (
              <div
                className={classNames(
                  styles.category_item,
                  item.id === selectedId && styles.active,
                )}
              >
                <div
                  className={classNames(styles.name)}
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
                  <DeleteOutlined
                    title={t("common.delete")}
                    onClick={() => {
                      if (!item.isLeaf) {
                        return notification.warning({
                          message: t("nativeLibrary.operationFailed"),
                          description: t("nativeLibrary.deleteChildrenFirst"),
                        });
                      }
                      handleDelete(item.id);
                    }}
                  />
                  <CopyOutlined
                    title={t("nativeLibrary.copy")}
                    onClick={() => handleClone(item.id)}
                  />
                  <PlusOutlined
                    title={t("nativeLibrary.addChild")}
                    onClick={() => onAdd(item.id, item.pid as number)}
                  />
                </Space>
              </div>
            );
          }}
          style={{
            marginTop: "10px",
          }}
        />

        {!filteredCategoryTree.length ? (
          <Row justify={"center"} style={{ marginTop: "40px" }}>
            {t("common.empty")}
          </Row>
        ) : (
          <Row justify={"center"} style={{ padding: "10px 0" }}>
            <Pagination {...pagination} size="small" />
          </Row>
        )}
      </ConfigProvider>
    </div>
  );
}
