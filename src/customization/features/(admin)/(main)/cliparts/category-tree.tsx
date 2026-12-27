import Pagination, { type PaginationProps } from "@/components/ui/pagination";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { cloneClipartCategory, deleteClipartCategory } from "@pod/services/clipart";
import { IResourceCategory } from "@pod/types/resource";
import { App, ConfigProvider, Row, Tree } from "antd";

import { CategoryRowsLoading, ResourceCategoryRow } from "@pod/components/ResourceCategoryList";

export default function CategoryTree({
  loading,
  categoryTree,
  selectedId,
  onSelect,
  onAdd,
  onChange,
  loadTreeNode,
  searchKeyword,
  pagination,
}: {
  loading: boolean;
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
  pagination: PaginationProps;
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
  async function handleClone(id: number) {
    try {
      const { data } = await cloneClipartCategory(id);
      if (data) {
        notification.success({
          message: t("nativeLibrary.success"),
          description: t("nativeLibrary.copied"),
        });
        onChange();
      }
    } catch {
      // The RPC adapter reports failures through the notification bridge.
    }
  }

  return (
    <div className="min-h-0 min-w-0" data-resource-pane="categories">
      <AdminSubmitSearch
        className="admin-search-control"
        allowClear
        size={"large"}
        placeholder={t("nativeLibrary.enter")}

        onSearch={searchKeyword}
      />
      {loading ? (
        <CategoryRowsLoading />
      ) : (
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
              treeData={categoryTree}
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

          {!categoryTree.length ? (
            <Row justify={"center"} className="mt-[40px]">
              {t("common.empty")}
            </Row>
          ) : null}
          {Boolean(pagination.total) && (
            <Row data-resource-pagination justify={"center"} className="py-[10px]">
              <Pagination compact {...pagination} />
            </Row>
          )}
        </ConfigProvider>
      )}
    </div>
  );
}
