import { useAdminT } from "@/i18n/admin/client";
import { Scaffold } from "@pod/components";
import { fetchClipartCategoryTreeLazy } from "@pod/services/clipart";
import { useResourcePoolStore } from "@pod/stores/artwork/resourcePool";
import { IResourceCategory } from "@pod/types/resource";
import { updateTreeData } from "@pod/utils/tree";
import { PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest, useUnmount } from "ahooks";
import { Button, Space, Typography } from "antd";
import ResourceWorkspace from "@pod/components/ResourceWorkspace";
import { useRef, useState } from "react";
import BasicInformation from "./basic-information";
import CategoryChildren from "./category-children";
import CategoryTree from "./category-tree";

export default function ClipartsPage() {
  const t = useAdminT();
  const [categoryTree, setCategoryTree] = useState<IResourceCategory[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [params, setParams] = useState({ limit: 20, page: 1, keyword: "" });
  const [total, setTotal] = useState(0);
  const generation = useRef(0);
  const [hasLoadedTree, setHasLoadedTree] = useState(false);

  // Root searches and pages have one request authority. Child loads cannot
  // overwrite a new search/page, even if their requests finish later.
  const { loading, run: loadRoot } = useRequest(
    async (query: typeof params, version: number) => {
      const { data } = await fetchClipartCategoryTreeLazy(query.keyword ? undefined : 0, query);
      return { data, query, version };
    },
    {
      defaultParams: [{ limit: 20, page: 1, keyword: "" }, 0],
      onSuccess({ data, query, version }) {
        if (generation.current !== version) return;
        const last = Math.max(1, Math.ceil(data.total / query.limit));
        if (!data.rows.length && query.page > last) {
          requestPage({ ...query, page: last });
          return;
        }
        setTotal(data.total);
        setCategoryTree(query.keyword ? searchTree(data.rows) : data.rows);
      },
      onError() {
        setCategoryTree([]);
        setTotal(0);
        // The RPC adapter already displays the failed request.
      },
      onFinally: () => setHasLoadedTree(true),
    },
  );

  function requestPage(query: typeof params) {
    const version = ++generation.current;
    setParams(query);
    loadRoot(query, version);
  }

  function refresh() {
    requestPage(params);
  }

  async function loadTreeNode(
    id: number,
    query: NonNullable<Parameters<typeof fetchClipartCategoryTreeLazy>[1]>,
  ) {
    const version = generation.current;
    const { data } = await fetchClipartCategoryTreeLazy(id, { ...query, page: 1 });
    if (generation.current !== version) return;
    setCategoryTree((tree) => updateTreeData(tree, id, data.rows));
  }

  const pagination = {
    current: params.page,
    pageSize: params.limit,
    total,
    disabled: loading,
    showSizeChanger: true,
    onChange: (page: number, limit: number) => requestPage({ ...params, page, limit }),
  };

  const [creating, setCreating] = useState(false);
  const [parentId, setParentId] = useState<number | null>(null);

  /**
   * 退出此页面自动清理剪贴画资源缓存
   */
  const { setCategoryTree: setCategoryTree1, setGroupCategoryTree } = useResourcePoolStore();
  useUnmount(() => {
    setCategoryTree1(() => []);
    setGroupCategoryTree(() => []);
  });

  return (
    <Scaffold
      title={t("nativeLibrary.clipartCategories")}
      loading={loading}
      initialSkeleton="resources"
      initialLoading={loading && !hasLoadedTree}
      actions={
        <Space>
          <Button type={"text"} href={"https://doc.shoppaas.co/web/#/5/170"} target={"_blank"}>
            {t("nativeLibrary.help")} <QuestionCircleOutlined />
          </Button>
          <Button
            type={"primary"}
            size={"large"}
            icon={<PlusOutlined />}
            onClick={() => {
              setSelectedId(null);
              setCreating(true);
            }}
          >
            {t("nativeLibrary.createCategory")}
          </Button>
        </Space>
      }
    >
      <ResourceWorkspace>
        <CategoryTree
          categoryTree={categoryTree}
          onChange={refresh}
          selectedId={selectedId}
          onSelect={(id) => {
            setParentId(null);
            setSelectedId(id);

            if (!id) {
              setCreating(false);
            }
          }}
          onAdd={(pid) => {
            setParentId(pid);
            setSelectedId(null);
            setCreating(true);
          }}
          loadTreeNode={loadTreeNode}
          searchKeyword={(keyword) => requestPage({ ...params, page: 1, keyword })}
          pagination={pagination}
        />
        {selectedId || creating ? (
          <CategoryEditor
            id={selectedId}
            onChange={(id) => {
              refresh();
              if (id !== selectedId) {
                setSelectedId(id);
              }
            }}
            parentId={parentId}
          />
        ) : (
          <div data-resource-pane="empty">
            <Space wrap>
              <Typography.Text type={"secondary"}>
                {t("nativeLibrary.createCategoryHelp")}
              </Typography.Text>
              <Button
                ghost
                type={"primary"}
                onClick={() => {
                  setCreating(true);
                }}
              >
                {t("nativeLibrary.createCategory")}
              </Button>
            </Space>
          </div>
        )}
      </ResourceWorkspace>
    </Scaffold>
  );
}

function searchTree(rows: IResourceCategory[]) {
  const byId = new Map(
    rows.map((row) => [row.id, { ...row, children: [] as IResourceCategory[], isLeaf: true }]),
  );
  const roots: IResourceCategory[] = [];
  for (const node of byId.values()) {
    const parent = node.pid == null ? undefined : byId.get(node.pid);
    if (!parent || parent === node) roots.push(node);
    else {
      parent.children.push(node);
      parent.isLeaf = false;
    }
  }
  return roots;
}

function CategoryEditor({
  id,
  onChange,
  parentId,
}: {
  id: number | null;
  onChange(id: number): void;
  parentId: number | null;
}) {
  return (
    <>
      <div data-resource-pane="details">
        <BasicInformation id={id} onChange={onChange} parentId={parentId} />
      </div>
      <div data-resource-pane="assets">
        <CategoryChildren categoryId={id} />
      </div>
    </>
  );
}
