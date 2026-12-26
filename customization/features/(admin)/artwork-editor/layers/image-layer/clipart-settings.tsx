import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useResourceEdit, useEditorResources } from "../use-layer-edit";
import { useLayerEdit } from "../use-layer-edit";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LazyContainer } from "@pod/components";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import { useReposition, UseRepositionObject } from "@pod/hooks/artwork";
import { fetchClipartCategoryTreeLazy, findParentIds } from "@pod/services/clipart";
import { fetchRelationResource } from "@pod/services/common";
import { useResourcePoolStore } from "@pod/stores/artwork/resourcePool";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { updateTreeData } from "@pod/utils/tree";
import { LoadingOutlined } from "@ant-design/icons";
import { useRequest, useUnmount } from "ahooks";
import { Form, Input, Row, Spin, TreeSelect } from "antd";
import classNames from "classnames";
import { memo, useEffect, useMemo, useState } from "react";
import MiniButton from "../../mini-button";
import ImageGroup from "../image-group";
import ClipartSearch from "../image-layer/clipart-search";
import { AddButton1 } from "../resource-edits/add-button";
import ClipartFormModal from "../resource-edits/clipart-form";
import EditButton from "../resource-edits/edit-button";
import SearchButton from "../resource-edits/search-button";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function ClipartSettings() {
  const repositionObject = useReposition();

  return <ClipartSettingsInner repositionObject={repositionObject} />;
}

const ClipartSettingsInner = memo(function ClipartSettingsInner({
  repositionObject,
}: {
  repositionObject: UseRepositionObject;
}) {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();
  const { editLayers } = useEditorActions();
  const templateId = useEditor((state) => state.currentTemplateId);

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const currentLayer = useEditor(selectCurrentLayer);
  const resourceCategories = useEditorResources();
  const property = currentLayer?.property ?? {};

  // 如果没有该属性则给默认值
  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.clipart) {
        property.clipart = {};
      }
      if (property.clipart && !property.clipart.category) {
        property.clipart.category = {};
      }
    });
  }, [property.clipart]);
  const category = property.clipart?.category;

  // 查询默认值的所有父id，方便展开树
  const [parentIds, setParentIds] = useState<number[]>([]);

  function loadParentIds(id: number) {
    findParentIds(id).then((res) => {
      const parentIds = res.data || [];
      setParentIds(parentIds);

      // 递归查询直到目标节点
      if (parentIds.length) {
        let i = 0;

        async function load(id: number) {
          await loadTreeNode(id);

          i++;
          if (parentIds[i]) {
            load(parentIds[i]);
          }
        }

        load(parentIds[i]);
      }
    });
  }

  useEffect(() => {
    if (category?.valueCategoryId) {
      loadParentIds(category?.valueCategoryId);
    }
  }, [category]);

  // 可选剪贴画类别树
  const { categoryTree, setCategoryTree } = useResourcePoolStore();

  async function loadTreeNode(key = 0, data?: Parameters<typeof fetchClipartCategoryTreeLazy>[1]) {
    const children = (await fetchClipartCategoryTreeLazy(key, data)).data?.rows;
    if (key === 0) {
      setCategoryTree(() => children as IResourceCategory[]);
    } else if (children?.length) {
      setCategoryTree((origin) => {
        return updateTreeData(origin, key, children) as IResourceCategory[];
      });
    }

    pushToResourceCategories(children);
  }

  // 保存到资源库
  function pushToResourceCategories(children: IResourceCategory[] | undefined) {
    editResources((resourceCategories) => {
      const additionalMap = new Map<number, IResourceCategory>();
      for (const item of resourceCategories) {
        if (item.category_type === ResourceCategory.CLIPART_CATEGORY) {
          additionalMap.set(item.id, item);
        }
      }

      const newCategories: IResourceCategory[] = [];

      for (const item of children || []) {
        if (additionalMap.has(item.id)) {
          // 更新已存在的
          const existing = additionalMap.get(item.id)!;
          Object.assign(existing, item);
        } else {
          // 收集新增的
          newCategories.push(item);
        }
      }

      if (newCategories.length) {
        resourceCategories.push(...newCategories);
      }

      // 触发预览表单更新
      setTimeout(() => {
        updateEvent$.emit();
      }, 300);
    });
  }

  const { loading: categoryLoading } = useRequest(loadTreeNode, {
    manual: !!categoryTree.length,
  });

  useEffect(() => {
    if (resourceCategories.length < categoryTree.length) {
      pushToResourceCategories(categoryTree);
    }
  }, [categoryTree, resourceCategories]);

  // 已选类别下属剪贴画
  const {
    data: cliparts,
    loading,
    run,
    refresh: refreshOptions,
  } = useRequest(
    async (categoryId) => {
      if (categoryId) {
        return (await fetchRelationResource(ResourceType.IMAGE, categoryId)).data?.rows;
      }
    },
    {
      // 保存到资源库，方便预览表单使用；这里保存子级数据
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category1 = resourceCategories.find((item) => {
            return (
              item.id === category?.valueCategoryId &&
              item.category_type === ResourceCategory.CLIPART_CATEGORY
            );
          });
          if (category1) {
            category1.list = options || [];
          }
        });
      },
      manual: true,
    },
  );

  useEffect(() => {
    if (category?.valueCategoryId) {
      run(category.valueCategoryId);
    }
  }, [category?.valueCategoryId]);

  const clipartCategory = useMemo(() => {
    return {
      id: category?.valueCategoryId,
      list: cliparts,
    } as IResourceCategory;
  }, [category?.valueCategoryId, cliparts]);

  /**
   * 处理类别变化事件
   */
  function handleCategoryChange(value: number | null | undefined) {
    const selectedId = currentLayer?.id;
    editLayers((draftLayers) => {
      const currentLayer = draftLayers.find((item) => item.id === selectedId);
      if (!currentLayer) return;
      const layer = currentLayer;
      const category = layer.property.clipart?.category;
      if (!category) return;
      category!.valueCategoryId = value;
      category!.valueDefault = null;

      // 结束重新定位

      // 切换剪贴画时，重置定位信息
      if (layer.tools.clipart_reposition) {
        delete layer.tools.clipart_reposition;
      }

      // 清空关联的前置条件图层的设置
      const layerId = layer?.layer_id;
      draftLayers.forEach((item) => {
        if (item.property.condition?.layer?.value === layerId) {
          item.property.condition!.layer!.valueTargetIds = [];
        }
      });
    }, templateId ?? undefined);
    repositionObject.finishReposition();
  }

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  return (
    <>
      <Form layout={"vertical"} size={"large"}>
        <Form.Item label={editorT("选项标题:")}>
          <Input
            placeholder={editorT("请输入")}
            value={property.clipart?.title}
            onChange={(e) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipart!.title = e.target.value;
              });
            }}
          />
        </Form.Item>
        <Spin
          indicator={
            <LoadingOutlined style={{ fontSize: 24, color: "var(--color-primary)" }} spin />
          }
          spinning={loading || categoryLoading}
        >
          <Form.Item
            label={
              <SearchButton label={editorT("剪贴画")} onClick={() => setSearchModalOpen(true)} />
            }
            required
          >
            <TreeSelect
              rootClassName={styles.treeSelect}
              placeholder={editorT("请选择")}
              value={category?.valueCategoryId}
              onChange={handleCategoryChange}
              fieldNames={{ label: "name", value: "id" }}
              treeData={categoryTree}
              loadData={(node) => {
                return loadTreeNode(node.key as number, { orderType: "asc" });
              }}
              treeDefaultExpandedKeys={parentIds}
              loading={categoryLoading}
              treeNodeFilterProp={"name"}
              showSearch
              allowClear
            />
            <AddButton1
              onClick={() => {
                setIsAdd(true);
                setFormModalOpen(true);
              }}
            />
          </Form.Item>

          {!!category?.valueCategoryId && (
            <div>
              <RepositionPanel
                label={
                  resourceCategories.find(
                    (item) =>
                      item.id === category?.valueCategoryId &&
                      item.category_type === ResourceCategory.CLIPART_CATEGORY,
                  )?.name || editorT("未命名类别")
                }
                cliparts={cliparts}
                category={clipartCategory}
                onEdit={() => {
                  setIsAdd(false);
                  setFormModalOpen(true);
                }}
              />
              {!!cliparts?.length && <DefaultValuePanel cliparts={cliparts} category={category} />}
            </div>
          )}
        </Spin>
        <Form.Item>
          <Switch
            checked={property.clipart?.requiredOn}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipart!.requiredOn = value;
              });
            }}
            label={editorT("此选项是否必填")}
            tooltip={editorT("开启后，用户将必须选择此项")}
          />
        </Form.Item>
      </Form>

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <ClipartFormModal
          id={isAdd ? null : (category?.valueCategoryId ?? null)}
          onCancel={() => {
            setFormModalOpen(false);

            // 刷新数据
            if (category?.valueCategoryId) loadParentIds(category?.valueCategoryId);
            refreshOptions();
          }}
          onChange={(id) => {
            handleCategoryChange(id);

            if (isAdd) {
              // 新增模式，创建类别后进入编辑模式，可添加具体的选项
              setIsAdd(false);
            } else {
              // 编辑模式，保存后直接关闭弹窗
              setFormModalOpen(false);
            }

            // 刷新数据
            if (category?.valueCategoryId) loadParentIds(category?.valueCategoryId);
            refreshOptions();
          }}
        />
      </LazyContainer>

      {/* 搜索弹窗 */}
      <LazyContainer open={searchModalOpen} destroyOnHidden>
        <ClipartSearch
          onCancel={() => setSearchModalOpen(false)}
          onSelect={(res) => {
            setSearchModalOpen(false);

            handleCategoryChange(res.id);
            loadParentIds(res.id);
          }}
        />
      </LazyContainer>
    </>
  );
});

function DefaultValuePanel({
  cliparts,
  category,
}: {
  cliparts: IResource[];
  category: Partial<{
    valueDefault: number | null;
  }>;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!category.valueDefault) {
      setExpanded(false);
    }
  }, [category.valueDefault]);

  const selectedClipart = useMemo(() => {
    if (category.valueDefault) {
      setExpanded(true);
      return cliparts.find((item) => item.id === category.valueDefault);
    }
    return null;
  }, [cliparts, category.valueDefault]);

  return (
    <Form.Item label={editorT("剪贴画类别的默认值:")}>
      {selectedClipart && (
        <Row
          wrap={false}
          align={"bottom"}
          justify={"space-between"}
          className={styles.defaultValueChecked}
        >
          <div className={"text-ellipsis"}>{selectedClipart.name}</div>
          <div className={styles.clipartThumb}>
            {selectedClipart.color ? (
              <div
                className={styles.clipartColor}
                style={{ backgroundColor: selectedClipart.color }}
              />
            ) : (
              <img src={selectedClipart.thumb_image_url} alt={""} />
            )}
          </div>
        </Row>
      )}
      <div className={styles.insetPanel}>
        {expanded && (
          <ImageGroup
            selectable
            options={cliparts}
            value={category.valueDefault}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const category = draft.property.clipart!.category!;

                category.valueDefault = value;
              });
            }}
          />
        )}

        {!expanded && (
          <div style={{ textAlign: "center", marginBottom: "6px" }}>
            <MiniButton
              onClick={() => {
                setExpanded(true);
              }}
            >
              {editorT("显示剪贴画以选择默认值")}
            </MiniButton>
          </div>
        )}
        {(expanded || category.valueDefault) && (
          <div style={{ textAlign: "center", marginTop: "20px" }}>
            {selectedClipart && (
              <MiniButton
                onClick={() => {
                  editLayerDraft((draft) => {
                    const category = draft.property.clipart!.category!;

                    category.valueDefault = null;
                  });
                }}
              >
                {editorT("清除默认值")}
              </MiniButton>
            )}
          </div>
        )}
      </div>
    </Form.Item>
  );
}

function RepositionPanel({
  label,
  cliparts,
  category,
  onEdit,
}: {
  label: string;
  cliparts: IResource[] | undefined;
  category: IResourceCategory;
  onEdit: () => void;
}) {
  const editorT = useEditorT();

  const { startReposition, finishReposition, reposition } = useReposition();
  useUnmount(finishReposition);

  return (
    <div className={classNames(styles.repositionPanel, styles.insetPanel)}>
      <div className={"flex justify-between gap-x-10 overflow-hidden"}>
        <div className={"flex-1 overflow-hidden"}>
          <span className={"text-[12px] font-bold break-words text-[var(--editor-text)]"}>
            {label}
          </span>
          <EditButton onClick={onEdit} />
        </div>
        <div>
          {reposition ? (
            <MiniButton onClick={finishReposition}>{editorT("结束定位")}</MiniButton>
          ) : cliparts?.length ? (
            <MiniButton onClick={() => startReposition(category, false)}>
              {editorT("重新定位")}
            </MiniButton>
          ) : null}
        </div>
      </div>
      <Row className={styles.clipartOptions}>
        <ImageGroup options={cliparts} />
      </Row>
    </div>
  );
}
