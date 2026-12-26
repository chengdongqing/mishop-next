import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { LazyContainer } from "@pod/components";
import { useAdminSession } from "@pod/contexts/admin-session";
import {
  createArtworkCategory,
  deleteArtworkCategory,
  modifyArtworkCategory,
} from "@pod/services/artwork";
import { IArtworkCategory } from "@pod/types/artwork";
import { filterTreeData, getAllTreeIds, type Tree as CategoryNode } from "@pod/utils/tree";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SaveOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useSetState, useUpdateEffect } from "ahooks";
import {
  App,
  Button,
  ConfigProvider,
  Form,
  Input,
  Modal,
  Row,
  Space,
  Tree,
  TreeSelect,
} from "antd";
import classNames from "classnames";
import { Key, useEffect, useMemo, useState, useTransition } from "react";
import styles from "./styles.module.css";

export default function CategoryTree({
  categoryTree,
  selectedId = -1,
  onSelect,
  onChange,
}: {
  categoryTree: IArtworkCategory[];
  selectedId: number | undefined;
  onSelect(categoryId: number | undefined): void;
  onChange(): void;
}) {
  const t = useAdminT();
  const readOnly = useAdminSession()?.readOnly === true;
  const [keyword, setKeyword] = useState<string | null>(null);

  const filteredCategoryTree = useMemo(() => {
    if (keyword) {
      return filterTreeData(categoryTree, keyword);
    }

    return ([{ id: -1, name: t("nativeLibrary.all") }] as IArtworkCategory[]).concat(categoryTree);
  }, [categoryTree, keyword, t]);

  type CategoryTreeNode = IArtworkCategory & { key: number; children: CategoryTreeNode[] };
  const fullCategoryTree = useMemo(() => {
    const originals = new Map<number, IArtworkCategory>();
    function index(items: IArtworkCategory[]) {
      for (const item of items) {
        originals.set(item.id, item);
        index(item.children || []);
      }
    }
    index(categoryTree);
    function toNode(item: CategoryNode): CategoryTreeNode {
      return {
        ...(originals.get(item.id) ?? { id: item.id, name: item.name, pid: 0, createtime: 0 }),
        key: item.id,
        children: (item.children || []).map(toNode),
      };
    }
    return filteredCategoryTree.map(toNode);
  }, [categoryTree, filteredCategoryTree]);

  // 展开的节点
  const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
  useEffect(() => {
    if (keyword) {
      // 输入后展开所有
      setExpandedKeys(getAllTreeIds(filteredCategoryTree));
    } else {
      setExpandedKeys([]);
    }
  }, [keyword]);

  useUpdateEffect(() => {
    if (categoryTree.length) {
      setExpandedKeys(getAllTreeIds(categoryTree));
    }
  }, [categoryTree]);

  const { modal, notification } = App.useApp();

  /**
   * 处理删除
   */
  function handleDelete(id: number) {
    modal.confirm({
      title: t("nativeLibrary.deleteConfirm"),
      onOk() {
        return deleteArtworkCategory(id)
          .then((res) => {
            if (res.data) {
              notification.success({
                message: t("nativeLibrary.success"),
                description: t("nativeLibrary.deleted"),
              });

              if (id === selectedId) {
                onSelect(undefined);
              }
            }
          })
          .then(onChange);
      },
    });
  }

  const [modalState, setModalState] = useSetState<{
    open: boolean;
    parentId: number | null;
    currentCategory: IArtworkCategory | null;
  }>({
    open: false,
    parentId: null,
    currentCategory: null,
  });

  return (
    <div>
      <h2 className="m-0 mb-[12px] text-[14px] font-semibold leading-[32px] text-[var(--pod-admin-text)]">
        {t("nativeLibrary.designCategory")}
      </h2>
      <Input
        className="admin-search-control"
        allowClear
        placeholder={t("nativeLibrary.categoryName")}
        aria-label={t("nativeLibrary.searchCategory")}
        prefix={<AdminSearchGlyph classic={<SearchOutlined />} />}
        onChange={(e) => {
          setKeyword(e.target.value);
        }}
      />
      <ConfigProvider
        theme={{
          components: {
            Tree: {
              titleHeight: 36,
            },
          },
        }}
      >
        <Tree
          blockNode
          virtual={false}
          treeData={fullCategoryTree}
          expandedKeys={expandedKeys}
          fieldNames={{ key: "id", title: "name" }}
          titleRender={(node) => {
            const item = node;

            return (
              <div
                className={classNames(
                  styles.category_item,
                  item.id === selectedId && styles.active,
                )}
              >
                <button
                  type="button"
                  className={styles.name}
                  title={item.name}
                  aria-pressed={item.id === selectedId}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(item.id === -1 ? undefined : item.id);
                  }}
                >
                  {item.name}
                </button>
                {!readOnly && (
                  <Space className={styles.action} size={2}>
                    {item.id !== -1 && (
                      <>
                        <Button
                          type="text"
                          size="small"
                          title={t("common.delete")}
                          aria-label={t("nativeLibrary.deleteCategoryName", { name: item.name })}
                          icon={<DeleteOutlined />}
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDelete(item.id);
                          }}
                        />
                        <Button
                          type="text"
                          size="small"
                          title={t("common.edit")}
                          aria-label={t("nativeLibrary.editCategoryName", { name: item.name })}
                          icon={<EditOutlined />}
                          onClick={(event) => {
                            event.stopPropagation();
                            setModalState({
                              open: true,
                              parentId: null,
                              currentCategory: item,
                            });
                          }}
                        />
                      </>
                    )}
                    <Button
                      type="text"
                      size="small"
                      title={t("nativeLibrary.addChild")}
                      aria-label={t("nativeLibrary.addChildName", { name: item.name })}
                      icon={<PlusOutlined />}
                      onClick={(event) => {
                        event.stopPropagation();
                        setModalState({
                          open: true,
                          parentId: item.id === -1 ? 0 : item.id,
                          currentCategory: null,
                        });
                      }}
                    />
                  </Space>
                )}
              </div>
            );
          }}
          onExpand={(keys) => {
            setExpandedKeys(keys);
          }}
          className="mt-[10px] max-h-[min(58vh,580px)] overflow-auto [@media(max-width:850px)]:max-h-[220px]"
          selectable={false}
        />

        {!filteredCategoryTree.length && (
          <p className="my-[20px] text-center text-[13px] text-[var(--pod-admin-muted)]">
            {t("nativeLibrary.noCategory")}
          </p>
        )}
      </ConfigProvider>

      <LazyContainer open={modalState.open}>
        <FormModal
          categoryTree={categoryTree}
          parentId={modalState.parentId}
          category={modalState.currentCategory}
          onClose={() => {
            setModalState({
              open: false,
            });
          }}
          onChange={() => {
            onChange();
            setModalState({
              open: false,
            });
          }}
        />
      </LazyContainer>
    </div>
  );
}

function FormModal({
  categoryTree,
  parentId,
  category,
  open,
  onClose,
  onChange,
}: {
  categoryTree: IArtworkCategory[];
  parentId: number | null;
  category: IArtworkCategory | null;
  open?: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const t = useAdminT();
  const [form] = Form.useForm();
  const { notification } = App.useApp();
  const [treeData, setTreeData] = useState(categoryTree);

  useEffect(() => {
    if (!open) {
      return;
    }

    form.resetFields();
    if (category) {
      form.setFieldsValue(category);
      if (category.pid === 0) {
        form.setFieldValue("pid", undefined);
      }
    } else if (parentId) {
      form.setFieldValue("pid", parentId);
    }

    // 对树数据进行处理，父级不能选择自己
    if (category && category.id) {
      setTreeData(filterTreeData(categoryTree, category.id));
    } else {
      setTreeData(categoryTree);
    }
  }, [parentId, category, open]);

  // 对树数据进行处理，父级不能选择自己,递归过滤掉自己
  function filterTreeData(
    treeData: IArtworkCategory[],
    parentId: number | null,
  ): IArtworkCategory[] {
    return treeData
      .filter((data) => data.id !== parentId)
      .map((item) => {
        return {
          ...item,
          children: filterTreeData(item.children || [], parentId),
        };
      });
  }

  const [isPending, startTransition] = useTransition();

  /**
   * 处理表单提交
   */
  async function handleSubmit(values: Partial<IArtworkCategory>) {
    if (values.pid === undefined) values.pid = 0;

    startTransition(async () => {
      try {
        const res = await (category
          ? modifyArtworkCategory({ id: category.id, ...values })
          : createArtworkCategory(values));

        if (res.data) {
          notification.success({
            message:
              (category ? t("nativeLibrary.update") : t("nativeLibrary.create")) +
              t("nativeLibrary.successWord"),
          });
          onChange();
        }
      } catch {}
    });
  }

  return (
    <Modal
      open={open}
      width={"500px"}
      title={category ? t("nativeLibrary.updateCategory") : t("nativeLibrary.createCategory")}
      onCancel={onClose}
      footer={null}
    >
      <Form
        form={form}
        size={"large"}
        layout={"vertical"}
        onFinish={handleSubmit}
        style={{ marginTop: "30px" }}
      >
        <Form.Item label={t("nativeLibrary.parentCategory")} name={"pid"}>
          <TreeSelect
            allowClear
            placeholder={t("nativeLibrary.choose")}
            treeData={treeData}
            fieldNames={{ label: "name", value: "id" }}
          />
        </Form.Item>
        <Form.Item label={t("common.name")} name={"name"} rules={[{ required: true }]}>
          <Input placeholder={t("nativeLibrary.enter")} autoComplete={"off"} />
        </Form.Item>
        <Row justify={"center"} style={{ marginTop: "20px" }}>
          <Button type={"primary"} icon={<SaveOutlined />} htmlType={"submit"} loading={isPending}>
            {category ? t("nativeLibrary.update") : t("nativeLibrary.create")}
          </Button>
        </Row>
      </Form>
    </Modal>
  );
}
