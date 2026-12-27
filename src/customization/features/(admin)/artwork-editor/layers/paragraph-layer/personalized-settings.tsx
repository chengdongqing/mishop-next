import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit } from "../use-layer-edit";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
const ColorPickerTipsPng = "/pod-assets/artwork-editor/color-picker_tips.png";
import { LazyContainer } from "@pod/components";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import { ParagraphLayer } from "@pod/layers";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchColorCategories } from "@pod/services/color";
import { fetchRelationResource } from "@pod/services/common";
import { fetchFontCategories } from "@pod/services/font";

import { QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Form, Input, InputNumber, Radio, Select, Space, Tooltip } from "antd";
import classNames from "classnames";
import { memo, useEffect, useMemo, useState } from "react";
import ImageGroup from "../image-group";
import AddButton from "../resource-edits/add-button";
import ColorFormModal from "../resource-edits/color-form";
import EditButton from "../resource-edits/edit-button";
import FontFormModal from "../resource-edits/font-form";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function PersonalizedSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const exists = useLayerValue((layer) => !!layer?.property.individuation_paragraph);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.individuation_paragraph) {
        property.individuation_paragraph = ParagraphLayer.getDefaultIndividuationParagraph();
      }
    });
  }, [exists, editLayerDraft]);
  const ivp = useLayerPropertyFields("individuation_paragraph", [
    "layerToggleOn",
    "layerDefaultEnable",
    "option",
  ]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item>
        <Space direction={"vertical"} size={5}>
          <Switch
            checked={ivp?.layerToggleOn}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const ivp = draft.property.individuation_paragraph!;

                ivp!.layerToggleOn = value;
              });
            }}
            label={editorT("添加一个开关来控制此图层的显示")}
          />
          {ivp?.layerToggleOn && (
            <Switch
              checked={ivp.layerDefaultEnable}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivp = draft.property.individuation_paragraph!;

                  ivp!.layerDefaultEnable = value;
                });
              }}
              label={editorT("默认开启")}
            />
          )}
          {/*<Switch
            checked={individuation_paragraph?.rightToLeft}
            onChange={(value) => {
              individuation_paragraph!.rightToLeft = value
            }}
            label={'从右到左显示'}
          />*/}
        </Space>
      </Form.Item>
      <Form.Item label={editorT("个性化选项:")}>
        <Radio.Group
          value={ivp?.option}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;
              const property = draft.property;

              const { value } = e.target;
              ivp!.option = value;

              if (!value) {
                property.individuation_paragraph = Object.assign(
                  ParagraphLayer.getDefaultIndividuationParagraph(),
                  // 不重置开关相关状态
                  {
                    layerToggleOn: ivp?.layerToggleOn,
                    layerDefaultEnable: ivp?.layerDefaultEnable,
                  },
                );

                recomputeTextLayout(draft);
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
      {ivp?.option === 1 && <PersonalizationItems />}
    </Form>
  );
}

function PersonalizationItems() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const ivp = useLayerPropertyFields("individuation_paragraph", [
    "allowEmoji",
    "inputLimit",
    "inputLineLimit",
    "inputParse",
    "requiredOn",
  ])!;

  return (
    <>
      <ParagraphPersonalTitle />
      <ParagraphPersonalPlaceholder />
      <ParagraphPersonalRemark />
      <Form.Item label={editorT("输入文本大小写:")}>
        <Radio.Group
          value={ivp.inputParse}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp.inputParse = e.target.value;
            });
          }}
        >
          <Space direction={"vertical"} size={4}>
            <Radio value={1}>{editorT("不限")}</Radio>
            <Radio value={2}>{editorT("小写")}</Radio>
            <Radio value={3}>{editorT("大写")}</Radio>
            <Radio value={4}>{editorT("单词首字母大写")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      <Form.Item label={editorT("表情限制:")}>
        <Radio.Group
          value={ivp.allowEmoji ?? true}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp.allowEmoji = e.target.value;
            });
          }}
        >
          <Space direction={"vertical"} size={4}>
            <Radio value={true}>{editorT("允许输入表情")}</Radio>
            <Radio value={false}>{editorT("不允许输入表情")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      <Form.Item label={editorT("文本字符限制:")}>
        <InputNumber
          min={1}
          max={1000}
          style={{ width: "100%" }}
          value={ivp.inputLimit}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp.inputLimit = value;
            });
          }}
        />
      </Form.Item>
      <Form.Item
        label={editorT("文本行数限制:")}
        extra={
          !!ivp.inputLineLimit && (
            <span className={"mt-1 inline-block text-[var(--editor-text)]"}>
              {editorT("注：限制行数后将不再自动换行")}
            </span>
          )
        }
      >
        <InputNumber
          min={1}
          max={99}
          style={{ width: "100%" }}
          value={ivp.inputLineLimit}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp.inputLineLimit = value;

              recomputeTextLayout(draft);
            });
          }}
        />
      </Form.Item>
      <MemoAffixControl />
      <MemoColorControl />
      <MemoFontControl />
      <Form.Item>
        <Switch
          checked={ivp.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>
    </>
  );
}

function ColorControl() {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const ivp = useLayerPropertyFields("individuation_paragraph", [
    "colorOption",
    "colorSelectCategory",
    "colorTitle",
    "inputColorChangeOn",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const ivp = draft.property.individuation_paragraph!;

      if (!ivp.colorOption) {
        ivp.colorOption = 2;
      }
      if (!ivp.colorSelectCategory) {
        ivp.colorSelectCategory = {};
      }
    });
  }, [ivp.colorSelectCategory]);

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
                (c) => c.id === item.id && c.category_type === ResourceCategory.COLOR_CATEGORY,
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
      if (ivp.colorSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.COLOR, ivp.colorSelectCategory.value)).data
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
              item.id === ivp.colorSelectCategory?.value &&
              item.category_type === ResourceCategory.COLOR_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [ivp.colorSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return colorCategories?.find((item) => item.id === ivp.colorSelectCategory?.value)?.name;
  }, [colorCategories, ivp.colorSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        checked={ivp.inputColorChangeOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const ivp = draft.property.individuation_paragraph!;

            ivp.inputColorChangeOn = value;
          });
        }}
        label={editorT("允许用户更改颜色")}
      />
      {ivp.inputColorChangeOn && (
        <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("颜色选项:")}>
            <Radio.Group
              value={ivp.colorOption}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivp = draft.property.individuation_paragraph!;

                  ivp.colorOption = e.target.value;
                });
              }}
            >
              <Space direction={"vertical"} size={4}>
                <Radio value={1}>{editorT("从颜色类别中选择")}</Radio>
                <Radio value={2}>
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
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={ivp.colorTitle}
              placeholder={"Select a Color"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivp = draft.property.individuation_paragraph!;

                  ivp.colorTitle = e.target.value;
                });
              }}
            />
          </Form.Item>
          {ivp.colorOption === 1 && (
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
                  value={ivp.colorSelectCategory?.value}
                  options={colorCategories}
                  fieldNames={{ label: "name", value: "id" }}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const ivp = draft.property.individuation_paragraph!;

                      ivp.colorSelectCategory!.value = value;
                      ivp.colorSelectCategory!.selectID = null;
                    });
                  }}
                />

                {ivp.colorSelectCategory?.value && (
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
              {!!colors?.length && (
                <>
                  <ImageGroup
                    selectable
                    options={colors}
                    value={ivp.colorSelectCategory?.selectID}
                    onChange={(value) => {
                      editLayerDraft((draft) => {
                        const ivp = draft.property.individuation_paragraph!;

                        ivp.colorSelectCategory!.selectID = value;
                      });
                    }}
                  />
                  {!!ivp.colorSelectCategory?.selectID && (
                    <div className={"mt-5 text-center"}>
                      <MiniButton
                        onClick={() => {
                          editLayerDraft((draft) => {
                            const ivp = draft.property.individuation_paragraph!;

                            ivp.colorSelectCategory!.selectID = null;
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
      )}

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <ColorFormModal
          id={isAdd ? null : (ivp?.colorSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              setFormModalOpen(false);
              ivp.colorSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp!.colorSelectCategory!.value = id;
              ivp.colorSelectCategory!.selectID = null;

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

function FontControl() {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const ivp = useLayerPropertyFields("individuation_paragraph", [
    "fontSelectCategory",
    "fontTitle",
    "inputFontChangeOn",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const ivp = draft.property.individuation_paragraph!;

      if (!ivp.fontSelectCategory) {
        ivp.fontSelectCategory = {};
      }
    });
  }, [ivp.fontSelectCategory]);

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
                (c) => c.id === item.id && c.category_type === ResourceCategory.FONT_CATEGORY,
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
      if (ivp.fontSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.FONT, ivp.fontSelectCategory?.value)).data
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
              item.id === ivp.fontSelectCategory?.value &&
              item.category_type === ResourceCategory.FONT_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [ivp.fontSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return fontCategories?.find((item) => item.id === ivp.fontSelectCategory?.value)?.name;
  }, [fontCategories, ivp.fontSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        checked={ivp.inputFontChangeOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const ivp = draft.property.individuation_paragraph!;

            ivp.inputFontChangeOn = value;
          });
        }}
        label={editorT("允许用户更改字体")}
      />
      {ivp.inputFontChangeOn && (
        <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={ivp.fontTitle}
              placeholder={"Select a Font"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivp = draft.property.individuation_paragraph!;

                  ivp.fontTitle = e.target.value;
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
              showSearch
              optionFilterProp={"name"}
              value={ivp.fontSelectCategory?.value}
              options={fontCategories}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivp = draft.property.individuation_paragraph!;

                  ivp.fontSelectCategory!.value = value;
                  ivp.fontSelectCategory!.selectID = null;
                });
              }}
            />
            {ivp.fontSelectCategory?.value && (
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
                value={ivp.fontSelectCategory?.selectID}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const ivp = draft.property.individuation_paragraph!;

                    ivp.fontSelectCategory!.selectID = value;
                  });
                }}
              />
              {!!ivp.fontSelectCategory?.selectID && (
                <div className={"mt-5 text-center"}>
                  <MiniButton
                    onClick={() => {
                      editLayerDraft((draft) => {
                        const ivp = draft.property.individuation_paragraph!;

                        ivp.fontSelectCategory!.selectID = null;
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
          id={isAdd ? null : (ivp?.fontSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              setFormModalOpen(false);
              ivp.fontSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const ivp = draft.property.individuation_paragraph!;

              ivp!.fontSelectCategory!.value = id;
              ivp.fontSelectCategory!.selectID = null;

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

function AffixControl() {
  const editorT = useEditorT();

  const individuation_paragraph = useLayerPropertyFields("individuation_paragraph", [
    "presuffixAuto",
    "frontText",
    "suffixText",
  ])!;
  const editLayerDraft = useLayerEdit();

  return (
    <Form.Item>
      <Space>
        <Switch
          checked={individuation_paragraph.presuffixAuto}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const individuation_paragraph = draft.property.individuation_paragraph!;

              individuation_paragraph.presuffixAuto = value;
            });
          }}
        />
        <div style={{ paddingTop: "4px" }}>{editorT("启用前后缀")}</div>
      </Space>
      {individuation_paragraph.presuffixAuto && (
        <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("前缀:")}>
            <Input
              value={individuation_paragraph.frontText}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const individuation_paragraph = draft.property.individuation_paragraph!;

                  individuation_paragraph.frontText = e.target.value;
                  recomputeTextLayout(draft);
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("后缀:")}>
            <Input
              value={individuation_paragraph.suffixText}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const individuation_paragraph = draft.property.individuation_paragraph!;

                  individuation_paragraph.suffixText = e.target.value;
                  recomputeTextLayout(draft);
                });
              }}
            />
          </Form.Item>
        </div>
      )}
    </Form.Item>
  );
}

function ParagraphPersonalTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_paragraph?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const ivp = draft.property.individuation_paragraph!;

            ivp.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}

function ParagraphPersonalPlaceholder() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_paragraph?.placeholder);
  return (
    <Form.Item label={editorT("提示文字:")}>
      <Input.TextArea
        autoSize={{ minRows: 3 }}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const ivp = draft.property.individuation_paragraph!;

            ivp.placeholder = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}

function ParagraphPersonalRemark() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_paragraph?.remark);
  return (
    <Form.Item label={editorT("输入说明:")}>
      <Input.TextArea
        aria-label={editorT("输入说明")}
        value={value}
        onChange={(e) =>
          editLayerDraft((draft) => {
            draft.property.individuation_paragraph!.remark = e.target.value;
          })
        }
      />
    </Form.Item>
  );
}
const MemoAffixControl = memo(AffixControl);
const MemoColorControl = memo(ColorControl);
const MemoFontControl = memo(FontControl);
