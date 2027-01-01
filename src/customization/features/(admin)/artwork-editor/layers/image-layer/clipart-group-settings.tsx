import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useResourceEdit } from "../use-layer-edit";
import { useLayerEdit } from "../use-layer-edit";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LazyContainer } from "@pod/components";
import { ResourceCategory } from "@pod/enums/resource";
import { useReposition, UseRepositionObject } from "@pod/hooks/artwork";
import { fetchClipartCategoryTreeLazy, findParentIds } from "@pod/services/clipart";
import { fetchRelationTreeResources } from "@pod/services/common";
import { useResourcePoolStore } from "@pod/stores/artwork/resourcePool";
import { IResourceCategory } from "@pod/types/resource";
import { updateTreeData } from "@pod/utils/tree";
import { LoadingOutlined } from "@ant-design/icons";
import { useRequest, useUnmount } from "ahooks";
import { Form, Input, Row, Select, Spin, TreeSelect } from "antd";
import clsx from "clsx";
import { memo, useEffect, useMemo, useState } from "react";
import MiniButton from "../../mini-button";
import ImageGroup from "../image-group";
import ClipartSearch from "./clipart-search";
import ClipartFormModal from "../resource-edits/clipart-form";
import EditButton from "../resource-edits/edit-button";
import SearchButton from "../resource-edits/search-button";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function ClipartGroupSettings() {
  const repositionObject = useReposition();

  return <ClipartGroupSettingsInner repositionObject={repositionObject} />;
}

const ClipartGroupSettingsInner = memo(function ClipartGroupSettingsInner({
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

  const property = currentLayer?.property ?? {};

  // 如果没有该属性则给默认值
  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.clipartGroup) {
        property.clipartGroup = {};
      }
    });
  }, [property.clipartGroup]);
  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (property.clipartGroup && !property.clipartGroup.group) {
        property.clipartGroup.group = {};
      }
    });
  }, [property.clipartGroup]);
  const group = property.clipartGroup?.group;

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
    if (group?.valueCategoryId) {
      loadParentIds(group?.valueCategoryId);
    }
  }, [group]);

  // 所有可选类别
  const { groupCategoryTree: categoryTree, setGroupCategoryTree: setCategoryTree } =
    useResourcePoolStore();

  async function loadTreeNode(key = 0, data?: Parameters<typeof fetchClipartCategoryTreeLazy>[1]) {
    const children = (await fetchClipartCategoryTreeLazy(key, data)).data?.rows;
    if (key === 0) {
      setCategoryTree(() => children as IResourceCategory[]);
    } else if (children?.length) {
      setCategoryTree((origin) => {
        return updateTreeData(origin, key, children);
      });
    }
  }

  const { loading: categoryLoading } = useRequest(loadTreeNode, {
    manual: !!categoryTree.length,
  });

  // 当前组下面的所有子类别
  const {
    data: categories,
    loading,
    run,
    refresh: refreshOptions,
  } = useRequest(
    async (categoryId) => {
      return (await fetchRelationTreeResources(categoryId)).data;
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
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
      },
      manual: true,
    },
  );

  useEffect(() => {
    if (group?.valueCategoryId) {
      run(group.valueCategoryId);
    }
  }, [group?.valueCategoryId]);

  /**
   * 处理类别变化事件
   */
  function handleCategoryChange(value: number | null | undefined) {
    const selectedId = currentLayer?.id;
    editLayers((draftLayers) => {
      const currentLayer = draftLayers.find((item) => item.id === selectedId);
      if (!currentLayer) return;
      const group = currentLayer.property.clipartGroup?.group;
      if (!group) return;
      if (group.valueCategoryId === value) return;
      group!.valueCategoryId = value;
      group!.valueDefaultGroup = null;
      group!.valueDefault = null;

      // The positions belong to the previous set of child categories.
      delete currentLayer.tools.grouped_reposition;
      delete currentLayer.tools.__reposition;

      // 清空关联的前置条件图层的设置
      const layerId = currentLayer?.layer_id;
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
  const [editingId, setEditingId] = useState<number | null>(null);

  function handleClipartModalClose() {
    setFormModalOpen(false);

    // 刷新数据
    if (group?.valueCategoryId) loadParentIds(group?.valueCategoryId);
    refreshOptions();
  }

  return (
    <>
      <Form layout={"vertical"} size={"large"}>
        <Form.Item label={editorT("选项标题:")}>
          <Input
            placeholder={editorT("请输入")}
            value={property.clipartGroup?.title}
            onChange={(e) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipartGroup!.title = e.target.value;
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
              <SearchButton label={editorT("剪贴画组")} onClick={() => setSearchModalOpen(true)} />
            }
            required
          >
            <TreeSelect
              rootClassName={styles.treeSelect}
              placeholder={editorT("请选择")}
              value={group?.valueCategoryId}
              onChange={handleCategoryChange}
              onSelect={(_, option) => {
                editResources((resourceCategories) => {
                  if (
                    !resourceCategories.some((c) => {
                      return (
                        c.id === option.id && c.category_type === ResourceCategory.CLIPART_CATEGORY
                      );
                    })
                  ) {
                    resourceCategories.push(option);
                  }
                });
              }}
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
          </Form.Item>
          {!!group?.valueCategoryId && !!categories?.length && !!group && (
            <>
              <RepositionPanel
                categories={categories}
                onEdit={(categoryId) => {
                  setEditingId(categoryId);
                  setFormModalOpen(true);
                }}
              />
              <DefaultValuePanel categories={categories} group={group} />
            </>
          )}
        </Spin>
        <Form.Item label={editorT("提示文字:")}>
          <Input
            placeholder={editorT("如：请选择...")}
            value={property.clipartGroup?.placeholder}
            onChange={(e) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipartGroup!.placeholder = e.target.value;
              });
            }}
          />
        </Form.Item>
        <Form.Item>
          <Switch
            checked={property.clipartGroup?.tooltip}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipartGroup!.tooltip = value;
              });
            }}
            label={editorT("鼠标悬停时显示选项名称")}
          />
        </Form.Item>
        <Form.Item>
          <Switch
            checked={property.clipartGroup?.requiredOn}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const property = draft.property;

                property.clipartGroup!.requiredOn = value;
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
          id={editingId}
          onCancel={handleClipartModalClose}
          onChange={handleClipartModalClose}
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
  categories,
  group,
}: {
  categories: IResourceCategory[];
  group: Partial<{
    valueDefaultGroup: number | null;
    valueDefault: number | null;
  }>;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!group.valueDefaultGroup) {
      setExpanded(false);
    }
  }, [group.valueDefaultGroup]);

  // 已选的剪贴画类别组
  const selectedGroupCategory = useMemo(() => {
    if (group.valueDefaultGroup) {
      setExpanded(true);
      return categories.find((item) => item.id === group.valueDefaultGroup);
    }
    return null;
  }, [categories, group.valueDefaultGroup]);

  // 已选的剪贴画子类别
  const selectedClipart = useMemo(() => {
    if (group.valueDefault) {
      return selectedGroupCategory?.list.find((item) => item.id === group.valueDefault);
    }
    return null;
  }, [selectedGroupCategory, group.valueDefault]);

  return (
    <Form.Item label={editorT("组的默认值:")}>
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
          <>
            <Select
              allowClear
              options={categories}
              value={group.valueDefaultGroup}
              placeholder={editorT("选择剪贴画类别")}
              style={{ margin: "10px 0" }}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const group = draft.property.clipartGroup!.group!;

                  group.valueDefaultGroup = value;
                  group.valueDefault = null;
                });
              }}
            />
            <ImageGroup
              selectable
              options={selectedGroupCategory?.list}
              value={group.valueDefault}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const group = draft.property.clipartGroup!.group!;

                  group.valueDefault = value;
                });
              }}
            />
          </>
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
        {(expanded || group.valueDefaultGroup) && (
          <div style={{ textAlign: "center", marginTop: "20px" }}>
            {selectedClipart && (
              <MiniButton
                onClick={() => {
                  editLayerDraft((draft) => {
                    const group = draft.property.clipartGroup!.group!;

                    group.valueDefault = null;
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
  categories,
  onEdit,
}: {
  categories: IResourceCategory[];
  onEdit?: (categoryId: number) => void;
}) {
  const editorT = useEditorT();

  const [expanded, setExpanded] = useState(false);
  const { startReposition, finishReposition, reposition } = useReposition();
  useUnmount(finishReposition);

  return (
    <div className={clsx(styles.repositionPanel, styles.insetPanel)}>
      {expanded ? (
        categories.map((category) => (
          <div key={category.id} style={{ marginBottom: "10px" }}>
            <div className={"flex justify-between gap-x-10 overflow-hidden"}>
              <div className={"flex-1 overflow-hidden"}>
                <span className={"text-[12px] font-bold break-words text-[var(--editor-text)]"}>
                  {category.name}
                </span>
                {onEdit && <EditButton onClick={() => onEdit(category.id)} />}
              </div>
              <div>
                {reposition?.categoryId === category.id ? (
                  <MiniButton onClick={finishReposition}>{editorT("结束定位")}</MiniButton>
                ) : (
                  <MiniButton onClick={() => startReposition(category, true)}>
                    {editorT("重新定位")}
                  </MiniButton>
                )}
              </div>
            </div>
            <Row className={styles.clipartOptions}>
              <ImageGroup options={category.list} />
            </Row>
          </div>
        ))
      ) : (
        <MiniButton
          onClick={() => {
            setExpanded(true);
          }}
        >
          {editorT("显示剪贴画以重新定位")}
        </MiniButton>
      )}
    </div>
  );
}
