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
import { useMemo, useState } from "react";
import BasicInformation from "./basic-information";
import CategoryChildren from "./category-children";
import CategoryTree from "./category-tree";

export default function ClipartsPage() {
  const t = useAdminT();
  // 左侧树形结构
  const [categoryTree, setCategoryTree] = useState<IResourceCategory[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [params, setParams] = useState({
    limit: 20,
    page: 1,
    keyword: "",
  });
  const [total, setTotal] = useState(0);

  async function loadTreeNode(
    key: number | undefined = 0,
    data: NonNullable<Parameters<typeof fetchClipartCategoryTreeLazy>[1]> = { ...params },
    isSearch = false,
  ) {
    if (isSearch) {
      key = undefined;
    }
    // 点击父级节点，请求分页为1
    if (key !== 0) {
      data.page = 1;
    }
    if (isSearch && !data.keyword) {
      key = 0;
    }

    const categoryList = (await fetchClipartCategoryTreeLazy(key, data)).data;

    const children = categoryList?.rows;
    // 要是没有子节点，则将自身设置为叶子节点，防止树loadData造成请求死循环
    if (children?.length === 0) {
      const newCategoryTree = categoryTree.map((item) => {
        if (item.id === key) {
          item.isLeaf = true;
        }
        return item;
      });
      setCategoryTree(newCategoryTree);
      return;
    }
    if (key === 0) {
      setTotal(categoryList?.total || 0);
      setCategoryTree(children as IResourceCategory[]);
    } else if (isSearch && children?.length) {
      setTotal(categoryList?.total || 0);
      setCategoryTree(setSearchCategoryTree(children) as IResourceCategory[]);
    } else if (children?.length && key !== undefined) {
      setCategoryTree((origin) => {
        return updateTreeData(origin, key, children) as IResourceCategory[];
      });
    }
  }

  // 对没有传pid获取的节点进行处理(搜索时不应该限制pid)
  function setSearchCategoryTree(categories: IResourceCategory[]): IResourceCategory[] {
    // 创建一个映射，用于快速查找每个分类
    const categoryMap: { [key: number]: IResourceCategory } = {};
    const rootCategories: IResourceCategory[] = [];

    // 将所有分类放入映射中
    categories.forEach((category) => {
      categoryMap[category.id] = category;
    });

    // 遍历所有分类，将它们放入其父分类的 children 中
    categories.forEach((category) => {
      if (category.pid === 0) {
        // 如果 pid 为 0，说明这是一个根分类
        rootCategories.push(category);
      } else if (categoryMap[category.pid as number] && category.pid !== 0) {
        // 否则，将其放入其父分类的 children 中
        const parentCategory = categoryMap[category.pid as number];
        if (!parentCategory.children) {
          parentCategory.children = [];
        }
        category.isLeaf = true;
        parentCategory.isLeaf = false;
        if (!parentCategory.children.some((item) => item.id === category.id)) {
          parentCategory.children.push(category);
        }
      } else {
        rootCategories.push(category);
      }
    });
    rootCategories.forEach((category) => {
      if (!category.children) {
        category.isLeaf = true;
      }
    });
    return rootCategories;
  }

  // 搜索
  function searchKeyword(keyword: string) {
    setParams({
      ...params,
      page: 1,
      keyword: keyword,
    });

    loadTreeNode(undefined, { ...params, keyword }, true);
  }

  // 分页器
  const pagination = useMemo(() => {
    return {
      async onChange(current: number, pageSize: number) {
        setParams({
          page: current,
          limit: pageSize,
          keyword: params.keyword,
        });
        const pid = params.keyword ? undefined : 0;
        const children = (
          await fetchClipartCategoryTreeLazy(pid, {
            page: current,
            limit: pageSize,
            keyword: params.keyword,
          })
        ).data?.rows as IResourceCategory[];
        if (params.keyword) {
          setCategoryTree(setSearchCategoryTree(children) as IResourceCategory[]);
        } else {
          setCategoryTree(children as IResourceCategory[]);
        }
      },
      defaultCurrent: params.page,
      current: params.page,
      showSizeChanger: true,
      pageSize: params.limit,
      total,
    };
  }, [categoryTree]);

  const [hasLoadedTree, setHasLoadedTree] = useState(false);
  const { loading, refresh } = useRequest(loadTreeNode, {
    onFinally: () => setHasLoadedTree(true),
  });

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
          searchKeyword={searchKeyword}
          pagination={pagination}
        />
        {selectedId || creating ? (
          <CategoryEditor
            id={selectedId}
            onChange={(id) => {
              // refresh()
              const pid = params.keyword ? undefined : 0;
              const isSearch = !!params.keyword;
              loadTreeNode(pid, params, isSearch);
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
