import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { cloneClipartCategory, deleteClipartCategory } from "@pod/services/clipart";
import { IResourceCategory } from "@pod/types/resource";
import { filterTreeData } from "@pod/utils/tree";
import { SearchOutlined } from "@ant-design/icons";
import { App, ConfigProvider, Input, Pagination, Row, Tree } from "antd";
import { useDeferredValue, useMemo, useState } from "react";
import { ResourceCategoryRow } from "@pod/components/ResourceCategoryList";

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

  return (
    <div
      className="min-h-0 min-w-0 border-e border-[var(--pod-admin-border)] pe-[8px]"
      data-resource-pane="categories"
    >
      <Input
        className="admin-search-control"
        allowClear
        size={"large"}
        placeholder={t("nativeLibrary.enter")}
        suffix={<AdminSearchGlyph classic={<SearchOutlined />} />}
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
        <div data-resource-category-scroll>
          <Tree
            blockNode
            virtual={false}
            treeData={filteredCategoryTree}
            fieldNames={{ key: "id", title: "name" }}
            loadedKeys={[]}
            loadData={async (node) => {
              return loadTreeNode(node.key as number, { orderType: "asc" });
            }}
            titleRender={(node) => {
              const item = node as IResourceCategory;

              return (
                <ResourceCategoryRow
                  item={item}
                  selected={item.id === selectedId}
                  tree
                  onSelect={onSelect}
                  onDelete={() => {
                    if (!item.isLeaf)
                      return notification.warning({
                        message: t("nativeLibrary.operationFailed"),
                        description: t("nativeLibrary.deleteChildrenFirst"),
                      });
                    handleDelete(item.id);
                  }}
                  onClone={handleClone}
                  onAddChild={() => onAdd(item.id, item.pid as number)}
                />
              );
            }}
            className="mt-[10px]"
          />
        </div>

        {!filteredCategoryTree.length ? (
          <Row justify={"center"} className="mt-[40px]">
            {t("common.empty")}
          </Row>
        ) : (
          <Row data-resource-pagination justify={"center"} className="py-[10px]">
            <Pagination {...pagination} size="small" />
          </Row>
        )}
      </ConfigProvider>
    </div>
  );
}
