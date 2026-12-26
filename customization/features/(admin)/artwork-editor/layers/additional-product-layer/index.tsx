import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit } from "../use-layer-edit";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LazyContainer } from "@pod/components";
import { CheckIcon } from "@/components/icons/customization/common";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import { fetchAdditionalCategories } from "@pod/services/additionalProduct";
import { fetchRelationResource } from "@pod/services/common";
import { IAdditionalOptionCategory } from "@pod/types/artwork";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { DeploymentUnitOutlined, SettingOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Collapse, Form, Input, Select, Space, Tag, Typography } from "antd";
import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import MiniButton from "../../mini-button";
import ConditionSettings from "../condition-settings";
import AddButton from "../resource-edits/add-button";
import AdditionalProductFormModal from "../resource-edits/additional-product-form";
import EditButton from "../resource-edits/edit-button";
import Switch from "../switch";
import {
  layerFormClasses as styles,
  addOnChoiceClasses as addOn,
} from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function AdditionalProductLayerCollapse() {
  return (
    <Collapse
      ghost
      expandIconPosition={"end"}
      defaultActiveKey={[1]}
      className={styles.collapse}
      items={items}
    />
  );
}

const items = [
  {
    key: 1,
    label: (
      <Space>
        <SettingOutlined />
        <EditorLabel phrase="附加商品设置" />
      </Space>
    ),
    children: <AdditionalProductSettings />,
  },
  {
    key: 2,
    label: (
      <Space>
        <DeploymentUnitOutlined />
        <EditorLabel phrase="条件设置" />
      </Space>
    ),
    children: <ConditionSettings />,
  },
];

function AdditionalProductSettings() {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const bp = useLayerValue((layer) => layer?.property.base_product);

  // 可选附加选项类别
  const {
    data: categories,
    loading,
    refresh: refreshCategories,
  } = useRequest(
    async () => {
      return (
        await fetchAdditionalCategories({
          orderType: "desc",
          orderBy: "id",
        })
      ).data?.rows;
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
        editResources((resourceCategories) => {
          const additionalMap = new Map<number, IResourceCategory>();
          for (const item of resourceCategories) {
            if (item.category_type === ResourceCategory.ADDITIONAL_PRODUCTS) {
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
    },
  );

  // 已选类别下属可选项
  const { data: additionalOptions, refresh: refreshOptions } = useRequest(
    async () => {
      if (bp?.category?.value) {
        return (await fetchRelationResource(ResourceType.PRODUCT, bp.category.value)).data?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === bp?.category?.value &&
              item.category_type === ResourceCategory.ADDITIONAL_PRODUCTS
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [bp?.category?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return categories?.find((item) => item.id === bp?.category?.value)?.name;
  }, [categories, bp?.category?.value]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Typography.Paragraph style={{ color: "var(--editor-text)" }}>
        {editorT(
          "此附加商品将显示在个性化表单上，但不会在设计上显示一个图层。您可以使用此功能创建供用户选择的额外商品。",
        )}
      </Typography.Paragraph>
      <Form.Item label={editorT("选项标题:")}>
        <Input
          placeholder={editorT("请输入")}
          value={bp?.text}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_product!;

              bp!.text = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item
        label={
          <AddButton
            label={editorT("附加商品类别")}
            onClick={() => {
              setIsAdd(true);
              setFormModalOpen(true);
            }}
          />
        }
        required
      >
        <Select
          allowClear
          showSearch
          optionFilterProp={"name"}
          loading={loading}
          placeholder={editorT("请选择")}
          options={categories}
          fieldNames={{ label: "name", value: "id" }}
          value={bp?.category?.value}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_product!;

              bp!.category!.value = value;
              bp!.category!.valueDefault = null;
            });
          }}
        />

        {bp?.category?.value && (
          <>
            <div className={classNames(styles.insetPanel, addOn.summary)}>
              <div className={addOn.summaryTitle}>
                <span className={"break-words"}>{currentName || editorT("未命名类别")}</span>
                <EditButton
                  onClick={() => {
                    setIsAdd(false);
                    setFormModalOpen(true);
                  }}
                />
              </div>
              {additionalOptions?.map((item) => (
                <Tag key={item.id} className={addOn.tag}>
                  {item.name}
                </Tag>
              ))}
            </div>
            {!!additionalOptions?.length && (
              <DefaultValuePanel additionalOptions={additionalOptions} category={bp?.category} />
            )}
          </>
        )}
      </Form.Item>
      <Form.Item>
        <Switch
          checked={bp?.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_product!;

              bp!.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <AdditionalProductFormModal
          id={isAdd ? null : (bp?.category?.value ?? null)}
          onCancel={() => {
            setFormModalOpen(false);

            refreshCategories();
            refreshOptions();
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_product!;

              bp!.category!.value = id;

              if (isAdd) {
                // 新增模式，创建类别后进入编辑模式，可添加具体的选项
                setIsAdd(false);
              } else {
                // 编辑模式，保存后直接关闭弹窗
                setFormModalOpen(false);
              }

              // 刷新数据
              refreshCategories();
              refreshOptions();
            });
          }}
        />
      </LazyContainer>
    </Form>
  );
}

function DefaultValuePanel({
  additionalOptions,
  category,
}: {
  additionalOptions?: IResource[];
  category?: Partial<IAdditionalOptionCategory>;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (category!.valueDefault) {
      setExpanded(true);
    } else {
      setExpanded(false);
    }
  }, [category!.valueDefault]);

  return (
    <div className={addOn.defaults}>
      <div className={addOn.defaultTitle}>{editorT("默认值:")}</div>
      <div className={styles.insetPanel}>
        {expanded ? (
          <div className={addOn.list}>
            {additionalOptions?.map((item) => (
              <div
                key={item.id}
                className={classNames(
                  addOn.item,
                  item.id === category?.valueDefault
                    ? "border-[var(--color-primary)]"
                    : "border-transparent",
                )}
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
                  editLayerDraft((draft) => {
                    const category = draft.property.base_product!.category!;

                    category!.valueDefault = item.id;
                  });
                }}
              >
                <span>{item.name}</span>
                <div
                  className={classNames(
                    addOn.marker,
                    item.id === category?.valueDefault ? "visible" : "invisible",
                  )}
                >
                  <CheckIcon className={addOn.markerIcon} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={addOn.action} style={{ marginBottom: "6px" }}>
            <MiniButton
              onClick={() => {
                setExpanded(true);
              }}
            >
              {editorT("显示可选项以选择默认值")}
            </MiniButton>
          </div>
        )}
        {!!category?.valueDefault && (
          <div className={addOn.action}>
            <MiniButton
              onClick={() => {
                editLayerDraft((draft) => {
                  const category = draft.property.base_product!.category!;

                  category!.valueDefault = null;
                });
              }}
            >
              {editorT("清除默认值")}
            </MiniButton>
          </div>
        )}
      </div>
    </div>
  );
}
