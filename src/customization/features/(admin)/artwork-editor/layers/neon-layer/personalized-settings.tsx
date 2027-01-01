import { spectrumOptionName } from "@pod/layers/neon/spectrum";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit } from "../use-layer-edit";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit } from "../use-layer-edit";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LazyContainer } from "@pod/components";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import ColorModal from "@pod/features/(admin)/artwork-editor/layers/neon-layer/color-modal";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchRelationResource } from "@pod/services/common";
import { fetchFontCategories } from "@pod/services/font";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { SettingOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Button, Form, Input, InputNumber, Select, Tooltip } from "antd";
import clsx from "clsx";
import { PropsWithChildren, ReactNode, useEffect, useMemo, useState } from "react";
import ImageGroup, { BaseImageProps } from "../image-group";
import AddButton from "../resource-edits/add-button";
import EditButton from "../resource-edits/edit-button";
import FontFormModal from "../resource-edits/font-form";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function PersonalizedSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const currentLayer = useEditor(selectCurrentLayer);
  const property = currentLayer?.property ?? {};

  const neon = property.neon ?? {};

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item label={editorT("默认文本:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={neon.text}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;
              const tools = draft.tools;

              const { value } = e.target;
              neon.text = value;
              tools.text = value;

              recomputeTextLayout(draft);
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("选项标题:")}>
        <Input
          value={neon.title}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.title = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("提示文字:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={neon.placeholder}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.placeholder = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("文本字符限制:")}>
        <InputNumber
          min={1}
          max={1000}
          style={{ width: "100%" }}
          value={neon.inputLimit}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.inputLimit = value;
            });
          }}
        />
      </Form.Item>
      <FontControl property={property} />
      <ColorControl layer={currentLayer!} />
      <PriceControl property={property} />
      <Form.Item label={editorT("说明文字:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={neon?.remark}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.remark = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Switch
          checked={neon.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>
    </Form>
  );
}

function FontControl({ property }: { property: Partial<IArtworkLayerProperty> }) {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const neon = property.neon ?? {};

  // 字体类别数据
  const { data: fontCategories, refresh: refreshCategories } = useRequest(
    async () => {
      const response = await fetchFontCategories();
      // 按ID降序排列，使新创建的类别显示在最顶部
      return response.data?.rows?.sort((a, b) => b.id - a.id);
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
        editResources((resourceCategories) => {
          const set = new Set<number>();
          resourceCategories.forEach((item) => {
            if (item.category_type === ResourceCategory.FONT_CATEGORY) {
              set.add(item.id);
            }
          });

          // 更新已存在的
          children?.filter((item) => {
            if (set.has(item.id)) {
              const c = resourceCategories.find(
                (c) => c.category_type === ResourceCategory.FONT_CATEGORY && c.id === item.id,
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

  // 字体子项数据
  const { data: fonts, refresh: refreshOptions } = useRequest(
    async () => {
      if (neon.fontCategory) {
        return (await fetchRelationResource(ResourceType.FONT, neon.fontCategory)).data?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === neon.fontCategory && item.category_type === ResourceCategory.FONT_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [neon.fontCategory],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return fontCategories?.find((item) => item.id === neon.fontCategory)?.name;
  }, [fontCategories, neon.fontCategory]);

  return (
    <Form.Item>
      <div className={"mb-4"}>
        <Switch
          checked={neon.inputFontChangeOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.inputFontChangeOn = value;
            });
          }}
          label={editorT("允许用户更改字体")}
        />
      </div>
      {neon.inputFontChangeOn && (
        <div className={clsx(styles.insetPanel)}>
          <Form.Item label={editorT("选项标题:")} className={"!mt-4"}>
            <Input
              value={neon.fontTitle}
              placeholder={"Select a Font"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const neon = draft.property.neon!;

                  neon.fontTitle = e.target.value;
                });
              }}
            />
          </Form.Item>
          <Form.Item
            label={
              <AddButton
                label={editorT("字体类别")}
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
              showSearch={{ optionFilterProp: "name" }}

              value={neon.fontCategory}
              options={fontCategories}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const neon = draft.property.neon!;

                  neon.fontCategory = value;
                  neon.fontDefaultId = null;
                });
              }}
            />
            {neon.fontCategory && (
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
          {!!fonts?.length && (
            <>
              <ImageGroup
                selectable
                options={fonts}
                value={neon.fontDefaultId}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const neon = draft.property.neon!;

                    neon.fontDefaultId = value;
                  });
                }}
              />
              {!!neon.fontDefaultId && (
                <div className={"mt-5 text-center"}>
                  <MiniButton
                    onClick={() => {
                      editLayerDraft((draft) => {
                        const neon = draft.property.neon!;

                        neon.fontDefaultId = null;
                      });
                    }}
                  >
                    {editorT("清除默认值")}
                  </MiniButton>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <FontFormModal
          id={isAdd ? null : (neon.fontCategory ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              setFormModalOpen(false);
              neon.fontDefaultId = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.fontCategory = id;
              neon.fontDefaultId = null;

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

function ColorControl({ layer }: { layer: IArtworkLayer }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const { property, tools: _unusedTools } = layer;
  const neon = property.neon ?? {};
  const { colors } = neon;

  const [isOpenModal, setIsOpenModal] = useState(false);

  function handleDefaultSelect(color: BaseImageProps<number>) {
    editLayerDraft((draft) => {
      const neon = draft.property.neon!;
      const tools = draft.tools;

      neon.colorCategory = color.id;
      tools.stroke = color.color;
      tools.shadowColor = color.color;
    });
  }

  return (
    <Form.Item>
      <Form.Item
        label={
          <div className={"flex w-full items-center justify-between"}>
            <span>{editorT("默认效果:")}</span>
            <Button
              type={"text"}
              size={"small"}
              icon={<SettingOutlined />}
              className={"!text-[var(--editor-text)]"}
              onClick={() => setIsOpenModal(true)}
            >
              {editorT("设置")}
            </Button>
          </div>
        }
        required
      >
        <ImageGroup
          selectable
          options={colors?.map((item) => ({ ...item, name: spectrumOptionName(item) }))}
          value={neon.colorCategory}
          onChange={(_, item) => {
            handleDefaultSelect(item);
          }}
        />
      </Form.Item>
      <div className={"mb-4"}>
        <Switch
          checked={neon.inputColorChangeOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.inputColorChangeOn = value;
            });
          }}
          label={editorT("允许用户更改效果")}
        />
      </div>
      {!!neon.inputColorChangeOn && (
        <div className={clsx(styles.insetPanel)}>
          <Form.Item label={editorT("选项标题:")} className={"!mt-4"}>
            <Input
              value={neon.colorTitle}
              placeholder={"Select a Color"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const neon = draft.property.neon!;

                  neon.colorTitle = e.target.value;
                });
              }}
            />
          </Form.Item>
        </div>
      )}

      <LazyContainer open={isOpenModal} destroyOnHidden>
        <ColorModal
          neon={neon}
          onClose={() => {
            setIsOpenModal(false);

            // Closing the presets editor must not reset a still-selected effect.
            if (
              neon.colors?.length &&
              !neon.colors.some((color) => color.id === neon.colorCategory)
            )
              handleDefaultSelect(neon.colors[0]);
          }}
        />
      </LazyContainer>
    </Form.Item>
  );
}

function PriceControl({ property }: { property: Partial<IArtworkLayerProperty> }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const neon = property.neon ?? {};

  useEffect(() => {
    editLayerDraft((draft) => {
      const neon = draft.property.neon!;

      if (!neon.colorPriceMap) {
        neon.colorPriceMap = {};
      }
    });
  }, [neon]);

  return (
    <Form.Item>
      <Form.Item>
        <Switch
          checked={neon.priceOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;

              neon.priceOn = value;
            });
          }}
          label={editorT("启用定制费用")}
        />
      </Form.Item>
      {neon.priceOn && (
        <div className={clsx(styles.insetPanel)}>
          <InlineFormItem label={editorT("字符数量")} bold>
            <Switch
              checked={neon.characterPriceOn}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const neon = draft.property.neon!;

                  neon.characterPriceOn = value;
                });
              }}
            />
          </InlineFormItem>
          {neon.characterPriceOn && (
            <>
              <InlineFormItem label={editorT("免费字符")}>
                <InputNumber
                  style={{ width: "100%" }}
                  suffix={<span className={"text-gray-500"}>{editorT("个")}</span>}
                  maxLength={3}
                  min={0}
                  precision={0}
                  value={neon.characterFreeLimit ?? 0}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const neon = draft.property.neon!;

                      neon.characterFreeLimit = value ?? 0;
                    });
                  }}
                />
              </InlineFormItem>
              <InlineFormItem label={editorT("超出费用")}>
                <InputNumber
                  style={{ width: "100%" }}
                  suffix={<span className={"text-gray-500"}>{editorT("/字")}</span>}
                  max={99999.99}
                  min={0}
                  precision={2}
                  value={neon.characterPrice ?? 0}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const neon = draft.property.neon!;

                      neon.characterPrice = value ?? 0;
                    });
                  }}
                />
              </InlineFormItem>
            </>
          )}
          <InlineFormItem label={editorT("彩灯效果")} bold>
            <Switch
              checked={neon.colorPriceOn}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const neon = draft.property.neon!;

                  neon.colorPriceOn = value;
                });
              }}
            />
          </InlineFormItem>
          {neon.colorPriceOn &&
            neon.colors?.map((item) => (
              <InlineFormItem
                key={item.id}
                label={
                  <Tooltip title={spectrumOptionName(item)}>
                    <div className={"h-[30px] w-[30px] overflow-hidden rounded"}>
                      {item.thumb_image_url ? (
                        <img alt={""} src={item.thumb_image_url} className={"h-full w-full"} />
                      ) : (
                        <div className={"h-full w-full"} style={{ background: item.color }} />
                      )}
                    </div>
                  </Tooltip>
                }
              >
                <InputNumber
                  style={{ width: "100%" }}
                  max={99999.99}
                  min={0}
                  precision={2}
                  value={neon.colorPriceMap?.[item.id] ?? 0}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const neon = draft.property.neon!;

                      neon.colorPriceMap![item.id] = value ?? 0;
                    });
                  }}
                />
              </InlineFormItem>
            ))}
        </div>
      )}
    </Form.Item>
  );
}

function InlineFormItem({
  label,
  bold,
  children,
}: PropsWithChildren<{ label: ReactNode; bold?: boolean }>) {
  return (
    <Form.Item>
      <div className={"flex items-center gap-x-4"}>
        <span
          className={clsx("flex w-[65px] shrink-0 justify-end", {
            "font-bold": bold,
          })}
        >
          {label}
          {typeof label === "string" ? ":" : ""}
        </span>
        {children}
      </div>
    </Form.Item>
  );
}
