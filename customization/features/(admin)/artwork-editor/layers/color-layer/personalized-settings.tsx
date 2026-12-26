import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit } from "../use-layer-edit";
import { useLayerEdit } from "../use-layer-edit";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
const ColorPickerTipsPng = "/pod-assets/artwork-editor/color-picker_tips.png";
import { LazyContainer } from "@pod/components";
import { ColorOption } from "@pod/enums/layer";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchColorCategories } from "@pod/services/color";
import { fetchRelationResource } from "@pod/services/common";
import { IArtworkLayerProperty } from "@pod/types/artwork";
import { QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Form, Input, Radio, Select, Space, Tooltip } from "antd";
import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import ImageGroup from "../image-group";
import AddButton from "../resource-edits/add-button";
import ColorFormModal from "../resource-edits/color-form";
import EditButton from "../resource-edits/edit-button";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function PersonalizedSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const currentLayer = useEditor(selectCurrentLayer);
  const property = currentLayer?.property ?? {};
  const base_color = property.base_color;

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.base_color) {
        property.base_color = {};
      }
    });
  }, [property.base_color]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item>
        <Space direction={"vertical"} size={5}>
          <Switch
            checked={base_color?.layerToggleOn}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const base_color = draft.property.base_color!;

                base_color!.layerToggleOn = value;
              });
            }}
            label={editorT("添加一个开关来控制此图层的显示")}
          />
          {base_color?.layerToggleOn && (
            <Switch
              checked={base_color.layerDefaultEnable}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const base_color = draft.property.base_color!;

                  base_color!.layerDefaultEnable = value;
                });
              }}
              label={editorT("默认开启")}
            />
          )}
        </Space>
      </Form.Item>
      <Form.Item label={editorT("个性化选项:")}>
        <Radio.Group
          value={base_color?.option}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const base_color = draft.property.base_color!;
              const property = draft.property;

              const { value } = e.target;
              base_color!.option = value;

              if (!value) {
                property.base_color = {
                  layerToggleOn: base_color?.layerToggleOn,
                  layerDefaultEnable: base_color?.layerDefaultEnable,
                  colorOption: 2,
                  option: 0,
                };
              }
            });
          }}
        >
          <Space direction={"vertical"} size={4}>
            <Radio value={0}>{editorT("关闭个性化")}</Radio>
            <Radio value={1}>{editorT("启用个性化")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      {base_color?.option === 1 && <PersonalizedItems property={property} />}
    </Form>
  );
}

function PersonalizedItems({ property }: { property: Partial<IArtworkLayerProperty> }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const base_color = property.base_color!;

  return (
    <>
      <Form.Item label={editorT("选项标题:")}>
        <Input
          value={base_color.title}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const base_color = draft.property.base_color!;

              base_color.title = e.target.value;
            });
          }}
        />
      </Form.Item>
      <ColorControl property={property} />
      <Form.Item>
        <Switch
          checked={base_color.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const base_color = draft.property.base_color!;

              base_color.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>
    </>
  );
}

function ColorControl({ property }: { property: Partial<IArtworkLayerProperty> }) {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const bc = property.base_color!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const bc = draft.property.base_color!;

      if (!bc.colorSelectCategory) {
        bc.colorSelectCategory = {};
      }
    });
  }, [bc.colorSelectCategory]);

  // 颜色类别数据
  const { data: colorCategories, refresh: refreshCategories } = useRequest(
    async () => {
      const response = await fetchColorCategories();
      // 按ID降序排列，使新创建的类别显示在最顶部
      return response.data?.rows?.sort((a, b) => b.id - a.id);
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
        editResources((resourceCategories) => {
          const set = new Set<number>();
          resourceCategories.forEach((item) => {
            if (item.category_type === ResourceCategory.COLOR_CATEGORY) {
              set.add(item.id);
            }
          });

          // 更新已存在的
          children?.filter((item) => {
            if (set.has(item.id)) {
              const c = resourceCategories.find(
                (c) => c.category_type === ResourceCategory.COLOR_CATEGORY && c.id === item.id,
              );
              if (c) Object.assign(c, item);
            }
          });

          // 添加新增的
          const categories = children?.filter((item) => {
            return !set.has(item.id);
          });
          if (categories?.length) resourceCategories.push(...categories);

          // 触发预览表单更新
          setTimeout(() => {
            updateEvent$.emit();
          }, 300);
        });
      },
    },
  );

  // 颜色子项数据
  const { data: colors, refresh: refreshOptions } = useRequest(
    async () => {
      if (bc.colorSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.COLOR, bc.colorSelectCategory.value)).data
          ?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === bc.colorSelectCategory?.value &&
              item.category_type === ResourceCategory.COLOR_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [bc.colorSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return colorCategories?.find((item) => item.id === bc.colorSelectCategory?.value)?.name;
  }, [colorCategories, bc.colorSelectCategory?.value]);

  return (
    <Form.Item>
      <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
        <Form.Item label={editorT("颜色选项:")}>
          <Radio.Group
            value={bc.colorOption}
            onChange={(e) => {
              editLayerDraft((draft) => {
                const bc = draft.property.base_color!;

                bc.colorOption = e.target.value;
              });
            }}
          >
            <Space direction={"vertical"} size={4}>
              <Radio value={ColorOption.COLOR_CATEGORY}>{editorT("从颜色类别中选择")}</Radio>
              <Radio value={ColorOption.COLOR_PICKER}>
                {editorT("显示颜色选择器")}{" "}
                <Tooltip
                  title={<img src={ColorPickerTipsPng} style={{ width: "100%" }} alt={""} />}
                >
                  <QuestionCircleOutlined className={styles.helpIcon} />
                </Tooltip>
              </Radio>
            </Space>
          </Radio.Group>
        </Form.Item>
        {bc.colorOption === ColorOption.COLOR_CATEGORY && (
          <>
            <Form.Item
              label={
                <AddButton
                  label={editorT("颜色类别")}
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
                value={bc.colorSelectCategory?.value}
                options={colorCategories}
                fieldNames={{ label: "name", value: "id" }}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const bc = draft.property.base_color!;

                    bc.colorSelectCategory!.value = value;
                    bc.colorSelectCategory!.selectID = null;
                  });
                }}
              />

              {bc.colorSelectCategory?.value && (
                <div className={"mt-2"}>
                  <span className={"break-words"}>{currentName || editorT("未命名类别")}</span>
                  <EditButton
                    onClick={() => {
                      setIsAdd(false);
                      setFormModalOpen(true);
                    }}
                  />
                </div>
              )}
            </Form.Item>
            {/* 选项列表 */}
            {!!colors?.length && (
              <>
                <ImageGroup
                  selectable
                  options={colors}
                  value={bc.colorSelectCategory?.selectID}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const bc = draft.property.base_color!;

                      bc.colorSelectCategory!.selectID = value;
                    });
                  }}
                />
                {!!bc.colorSelectCategory?.selectID && (
                  <div className={"mt-5 text-center"}>
                    <MiniButton
                      onClick={() => {
                        editLayerDraft((draft) => {
                          const bc = draft.property.base_color!;

                          bc.colorSelectCategory!.selectID = null;
                        });
                      }}
                    >
                      {editorT("清除默认值")}
                    </MiniButton>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <ColorFormModal
          id={isAdd ? null : (bc.colorSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const bc = draft.property.base_color!;

              setFormModalOpen(false);
              bc.colorSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const bc = draft.property.base_color!;

              bc.colorSelectCategory!.value = id;
              bc.colorSelectCategory!.selectID = null;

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
    </Form.Item>
  );
}
