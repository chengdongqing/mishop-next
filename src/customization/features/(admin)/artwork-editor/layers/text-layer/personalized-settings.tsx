import { MaterialControl } from "./material-settings";
import { useEditorT } from "@/i18n/admin/editor-client";
import { TEXT_DATE_FORMATS } from "@pod/contracts/text-date-formats";
import { useResourceEdit } from "../use-layer-edit";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
const ColorPickerTipsPng = "/pod-assets/artwork-editor/color-picker_tips.png";
import { LazyContainer } from "@pod/components";
import { ColorOption, TextInputType } from "@pod/enums/layer";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import { TextLayer } from "@pod/layers";
import MulticolorFormModal from "@pod/features/(admin)/artwork-editor/layers/resource-edits/multicolor-form";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchColorCategories } from "@pod/services/color";
import { fetchRelationResource } from "@pod/services/common";
import { fetchFontCategories } from "@pod/services/font";
import { fetchMulticolorCategories } from "@pod/services/multicolor";

import { EMPTY_IMAGE } from "@pod/utils/common";
import { QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { App, ConfigProvider, Form, Input, InputNumber, Radio, Select, Space, Tooltip } from "antd";
import clsx from "clsx";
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

  const layerEvent$ = useEditor((state) => state.layerEvent$);
  const layerId = useLayerValue((layer) => layer?.layer_id);
  const exists = useLayerValue((layer) => !!layer?.property.individuation_text);
  const individuation_text = useLayerPropertyFields("individuation_text", [
    "layerToggleOn",
    "layerDefaultEnable",
    "option",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.individuation_text) {
        property.individuation_text = TextLayer.getDefaultIndividuationText();
      }
    });
  }, [exists, editLayerDraft]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item>
        <Space orientation={"vertical"} size={5}>
          <Switch
            checked={individuation_text?.layerToggleOn}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const individuation_text = draft.property.individuation_text!;

                individuation_text!.layerToggleOn = value;
              });
            }}
            label={editorT("添加一个开关来控制此图层的显示")}
          />
          {individuation_text?.layerToggleOn && (
            <Switch
              checked={individuation_text.layerDefaultEnable}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const individuation_text = draft.property.individuation_text!;

                  individuation_text!.layerDefaultEnable = value;
                });
              }}
              label={editorT("默认开启")}
            />
          )}
        </Space>
      </Form.Item>
      <Form.Item label={editorT("个性化选项:")}>
        <Radio.Group
          value={individuation_text?.option}
          onChange={(e) => {
            const { value } = e.target;
            editLayerDraft((draft) => {
              const property = draft.property;
              const individuation_text = property.individuation_text!;
              individuation_text.option = value;
              if (!value) {
                property.individuation_text = Object.assign(
                  TextLayer.getDefaultIndividuationText(),
                  {
                    layerToggleOn: individuation_text.layerToggleOn,
                    layerDefaultEnable: individuation_text.layerDefaultEnable,
                  },
                );
                recomputeTextLayout(draft);
              }
            });
            layerEvent$.emit({
              layerId: layerId!,
              data: { personalizeEnabled: value === 1 },
            });
          }}
        >
          <Space orientation={"vertical"} size={4}>
            <Radio value={0}>{editorT("关闭个性化")}</Radio>
            <Radio value={1}>{editorT("启用个性化")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      {individuation_text?.option === 1 && <PersonalizedItems />}
    </Form>
  );
}

function PersonalizedItems() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const ivt = useLayerPropertyFields("individuation_text", [
    "allowEmoji",
    "inputLimit",
    "inputParse",
    "inputType",
    "numberMax",
    "numberMin",
    "priceOn",
    "requiredOn",
    "textDataFormat",
  ])!;
  const { notification } = App.useApp();

  return (
    <>
      <TextPersonalTitle />
      <TextPersonalPlaceholder />
      <TextPersonalRemark />
      <Form.Item label={editorT("输入框类型:")}>
        <Radio.Group
          value={ivt.inputType}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              const value = e.target.value as TextInputType;
              ivt.inputType = value;
              ivt.inputLimit = null;

              if (value === TextInputType.DATE) {
                if (!ivt.textDataFormat) {
                  ivt.textDataFormat = "MM/DD/YYYY";
                }

                // 关闭定制费用
                ivt.priceOn = false;
              }
            });
          }}
        >
          <Space orientation={"vertical"} size={4}>
            <Radio value={TextInputType.NORMAL}>{editorT("普通输入框")}</Radio>
            <Radio value={TextInputType.NUMBER}>{editorT("数字输入框")}</Radio>
            <Radio value={TextInputType.DATE}>{editorT("日期选择器")}</Radio>
            <Radio value={TextInputType.ENGLISH}>{editorT("英文输入框（支持日耳曼语系）")}</Radio>
          </Space>
        </Radio.Group>
        {ivt.inputType === TextInputType.DATE && (
          <div className={styles.warningDescription} style={{ paddingBottom: 0 }}>
            {editorT("默认文本的内容必须是 YYYY-MM-DD 格式的日期（如：2022-04-30）")}
          </div>
        )}
      </Form.Item>
      {(ivt.inputType === TextInputType.NORMAL || ivt.inputType === TextInputType.ENGLISH) && (
        <Form.Item label={editorT("输入文本大小写:")}>
          <ConfigProvider
            theme={{
              token: {},
            }}
          >
            <Radio.Group
              value={ivt.inputParse}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.inputParse = e.target.value;
                });
              }}
            >
              <Space orientation={"vertical"} size={4}>
                <Radio value={1}>{editorT("不限")}</Radio>
                <Radio value={2}>{editorT("小写")}</Radio>
                <Radio value={3}>{editorT("大写")}</Radio>
                <Radio value={4}>{editorT("单词首字母大写")}</Radio>
              </Space>
            </Radio.Group>
          </ConfigProvider>
        </Form.Item>
      )}
      {ivt.inputType === TextInputType.NUMBER && (
        <>
          <Form.Item label={editorT("最小值:")}>
            <InputNumber
              min={Number.MIN_SAFE_INTEGER}
              max={Number.MAX_SAFE_INTEGER}
              style={{ width: "100%" }}
              value={ivt.numberMin}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  if (ivt.numberMax && value! > ivt.numberMax) {
                    ivt.numberMin = null;
                    notification.warning({
                      title: editorT("文本图层中个性化设置的最小值不能大于最大值!"),
                      duration: 1,
                    });
                    return;
                  }
                  ivt.numberMin = value;
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("最大值:")}>
            <InputNumber
              min={Number.MIN_SAFE_INTEGER}
              max={Number.MAX_SAFE_INTEGER}
              style={{ width: "100%" }}
              value={ivt.numberMax}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  if (ivt.numberMin && value! < ivt.numberMin) {
                    ivt.numberMax = null;
                    notification.warning({
                      title: editorT("文本图层中个性化设置的最大值不能小于最小值!"),
                      duration: 1,
                    });
                    return;
                  }
                  ivt.numberMax = value;
                });
              }}
            />
          </Form.Item>
        </>
      )}
      {ivt.inputType === TextInputType.NORMAL && (
        <Form.Item label={editorT("表情限制:")}>
          <Radio.Group
            value={ivt.allowEmoji ?? true}
            onChange={(e) => {
              editLayerDraft((draft) => {
                const ivt = draft.property.individuation_text!;

                ivt.allowEmoji = e.target.value;
              });
            }}
          >
            <Space orientation={"vertical"} size={4}>
              <Radio value={true}>{editorT("允许输入表情")}</Radio>
              <Radio value={false}>{editorT("不允许输入表情")}</Radio>
            </Space>
          </Radio.Group>
        </Form.Item>
      )}
      {(ivt.inputType === TextInputType.NORMAL || ivt.inputType === TextInputType.ENGLISH) && (
        <Form.Item label={editorT("文本字符限制:")}>
          <InputNumber
            aria-label={editorT("文本字符限制")}
            min={1}
            max={1000}
            style={{ width: "100%" }}
            value={ivt.inputLimit}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const ivt = draft.property.individuation_text!;

                ivt.inputLimit = value;
              });
            }}
          />
        </Form.Item>
      )}
      {ivt.inputType === TextInputType.DATE && (
        <Form.Item label={editorT("日期格式选择:")}>
          <ConfigProvider
            theme={{
              token: {},
            }}
          >
            <Radio.Group
              value={ivt.textDataFormat}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.textDataFormat = e.target.value;
                });
              }}
            >
              <Space orientation={"vertical"} size={4}>
                {TEXT_DATE_FORMATS.map((format) => (
                  <Radio key={format} value={format}>
                    {format}
                  </Radio>
                ))}
              </Space>
            </Radio.Group>
          </ConfigProvider>
        </Form.Item>
      )}
      <MemoAffixControl />
      <MaterialControl />
      {ivt.inputType !== TextInputType.DATE && <MemoPriceControl />}
      <MemoColorControl />
      <MemoFontControl />
      <Form.Item>
        <Switch
          checked={ivt.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              ivt.requiredOn = value;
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

  const ivt = useLayerPropertyFields("individuation_text", [
    "colorOption",
    "colorSelectCategory",
    "colorTitle",
    "inputColorChangeOn",
    "multicolorSelectCategory",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const ivt = draft.property.individuation_text!;

      if (!ivt.colorOption) {
        ivt.colorOption = ColorOption.COLOR_PICKER;
      }
      if (!ivt.colorSelectCategory) {
        ivt.colorSelectCategory = {};
      }
      if (!ivt.multicolorSelectCategory) {
        ivt.multicolorSelectCategory = {};
      }
    });
  }, [ivt.colorSelectCategory]);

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
      if (ivt.colorSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.COLOR, ivt.colorSelectCategory.value)).data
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
              item.id === ivt.colorSelectCategory?.value &&
              item.category_type === ResourceCategory.COLOR_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [ivt.colorSelectCategory?.value],
    },
  );

  // 颜色类别数据
  const { data: multicolorCategories, refresh: refreshMulticolorCategories } = useRequest(
    async () => {
      const response = await fetchMulticolorCategories();
      // 按ID降序排列，使新创建的类别显示在最顶部
      return response.data?.rows?.sort((a, b) => b.id - a.id);
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
        editResources((resourceCategories) => {
          const set = new Set<number>();
          resourceCategories.forEach((item) => {
            if (item.category_type === ResourceCategory.MULTICOLOR_CATEGORY) {
              set.add(item.id);
            }
          });

          // 更新已存在的
          children?.filter((item) => {
            if (set.has(item.id)) {
              const c = resourceCategories.find(
                (c) => c.id === item.id && c.category_type === ResourceCategory.MULTICOLOR_CATEGORY,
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
  // 彩色子项数据
  const { data: multicolorList, refresh: refreshMulticolorOptions } = useRequest(
    async () => {
      if (ivt.multicolorSelectCategory?.value) {
        const rows = (
          await fetchRelationResource(ResourceType.MULTICOLOR, ivt.multicolorSelectCategory.value)
        ).data?.rows;

        rows?.forEach((item) => {
          if (!item.color && !item.thumb_image_url) {
            item.thumb_image_url = EMPTY_IMAGE;
          }
        });

        return rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === ivt.multicolorSelectCategory?.value &&
              item.category_type === ResourceCategory.MULTICOLOR_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [ivt.multicolorSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formModalOpen1, setFormModalOpen1] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return colorCategories?.find((item) => item.id === ivt.colorSelectCategory?.value)?.name;
  }, [colorCategories, ivt.colorSelectCategory?.value]);
  const currentName1 = useMemo(() => {
    return multicolorCategories?.find((item) => item.id === ivt.multicolorSelectCategory?.value)
      ?.name;
  }, [multicolorCategories, ivt.multicolorSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        checked={ivt.inputColorChangeOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const ivt = draft.property.individuation_text!;

            ivt.inputColorChangeOn = value;
            if (value) {
              ivt.inputMaterialChangeOn = false;
              delete ivt.materialSelectCategory;
              delete draft.tools.material;
            }
          });
        }}
        label={editorT("允许用户更改颜色")}
      />
      {ivt.inputColorChangeOn && (
        <div className={clsx(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("颜色选项:")}>
            <Radio.Group
              value={ivt.colorOption}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.colorOption = e.target.value;
                });
              }}
            >
              <Space orientation={"vertical"} size={4}>
                <Radio value={ColorOption.COLOR_CATEGORY}>{editorT("从颜色类别中选择")}</Radio>
                <Radio value={ColorOption.MULTICOLOR_CATEGORY}>{editorT("从彩色类别中选择")}</Radio>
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
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={ivt.colorTitle}
              placeholder={"Select a Color"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.colorTitle = e.target.value;
                });
              }}
            />
          </Form.Item>
          {ivt.colorOption === ColorOption.COLOR_CATEGORY && (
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
                  showSearch={{ optionFilterProp: "name" }}

                  value={ivt.colorSelectCategory?.value}
                  options={colorCategories}
                  fieldNames={{ label: "name", value: "id" }}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const ivt = draft.property.individuation_text!;

                      ivt.colorSelectCategory!.value = value;
                      ivt.colorSelectCategory!.selectID = null;
                    });
                  }}
                />
                {ivt.colorSelectCategory?.value && (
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
                    value={ivt.colorSelectCategory?.selectID}
                    onChange={(value) => {
                      editLayerDraft((draft) => {
                        const ivt = draft.property.individuation_text!;

                        ivt.colorSelectCategory!.selectID = value;
                      });
                    }}
                  />
                  {!!ivt.colorSelectCategory?.selectID && (
                    <div className={"mt-5 text-center"}>
                      <MiniButton
                        onClick={() => {
                          editLayerDraft((draft) => {
                            const ivt = draft.property.individuation_text!;

                            ivt.colorSelectCategory!.selectID = null;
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

          {ivt.colorOption === ColorOption.MULTICOLOR_CATEGORY && (
            <>
              <Form.Item
                label={
                  <AddButton
                    label={editorT("彩色类别")}
                    onClick={() => {
                      setIsAdd(true);
                      setFormModalOpen1(true);
                    }}
                  />
                }
                required
              >
                <Select
                  allowClear
                  showSearch={{ optionFilterProp: "name" }}

                  value={ivt.multicolorSelectCategory?.value}
                  options={multicolorCategories}
                  fieldNames={{ label: "name", value: "id" }}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const ivt = draft.property.individuation_text!;

                      ivt.multicolorSelectCategory!.value = value;
                      ivt.multicolorSelectCategory!.selectID = null;
                    });
                  }}
                />
                {ivt.multicolorSelectCategory?.value && (
                  <div className={"mt-2"}>
                    <span className={"break-words"}>{currentName1 || editorT("未命名类别")}</span>
                    <EditButton
                      onClick={() => {
                        setIsAdd(false);
                        setFormModalOpen1(true);
                      }}
                    />
                  </div>
                )}
              </Form.Item>
              {!!multicolorList?.length && (
                <>
                  <ImageGroup
                    selectable
                    options={multicolorList}
                    value={ivt.multicolorSelectCategory?.selectID}
                    onChange={(value) => {
                      editLayerDraft((draft) => {
                        const ivt = draft.property.individuation_text!;

                        ivt.multicolorSelectCategory!.selectID = value;
                      });
                    }}
                  />
                  {!!ivt.multicolorSelectCategory?.selectID && (
                    <div className={"mt-5 text-center"}>
                      <MiniButton
                        onClick={() => {
                          editLayerDraft((draft) => {
                            const ivt = draft.property.individuation_text!;

                            ivt.multicolorSelectCategory!.selectID = null;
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
          id={isAdd ? null : (ivt.colorSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              setFormModalOpen(false);
              ivt.colorSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              ivt.colorSelectCategory!.value = id;
              ivt.colorSelectCategory!.selectID = null;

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
      <LazyContainer open={formModalOpen1}>
        <MulticolorFormModal
          id={isAdd ? null : (ivt.multicolorSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              setFormModalOpen1(false);
              ivt.multicolorSelectCategory!.selectID = null;

              refreshMulticolorCategories();
              refreshMulticolorOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              ivt.multicolorSelectCategory!.value = id;
              ivt.multicolorSelectCategory!.selectID = null;

              if (isAdd) {
                // 新增模式，创建类别后进入编辑模式，可添加具体的选项
                setIsAdd(false);
              } else {
                // 编辑模式，保存后直接关闭弹窗
                setFormModalOpen1(false);
              }

              // 刷新数据
              refreshMulticolorCategories();
              refreshMulticolorOptions();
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

  const ivt = useLayerPropertyFields("individuation_text", [
    "fontSelectCategory",
    "fontTitle",
    "inputFontChangeOn",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const ivt = draft.property.individuation_text!;

      if (!ivt.fontSelectCategory) {
        ivt.fontSelectCategory = {};
      }
    });
  }, [ivt.fontSelectCategory]);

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
      if (ivt.fontSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.FONT, ivt.fontSelectCategory?.value)).data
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
              item.id === ivt.fontSelectCategory?.value &&
              item.category_type === ResourceCategory.FONT_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [ivt.fontSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return fontCategories?.find((item) => item.id === ivt.fontSelectCategory?.value)?.name;
  }, [fontCategories, ivt.fontSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        checked={ivt.inputFontChangeOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const ivt = draft.property.individuation_text!;

            ivt.inputFontChangeOn = value;
          });
        }}
        label={editorT("允许用户更改字体")}
      />
      {ivt.inputFontChangeOn && (
        <div className={clsx(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={ivt.fontTitle}
              placeholder={"Select a Font"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.fontTitle = e.target.value;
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

              value={ivt.fontSelectCategory?.value}
              options={fontCategories}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.fontSelectCategory!.value = value;
                  ivt.fontSelectCategory!.selectID = null;
                });
              }}
            />
            {ivt.fontSelectCategory?.value && (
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
                value={ivt.fontSelectCategory?.selectID}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const ivt = draft.property.individuation_text!;

                    ivt.fontSelectCategory!.selectID = value;
                  });
                }}
              />
              {!!ivt.fontSelectCategory?.selectID && (
                <div className={"mt-5 text-center"}>
                  <MiniButton
                    onClick={() => {
                      editLayerDraft((draft) => {
                        const ivt = draft.property.individuation_text!;

                        ivt.fontSelectCategory!.selectID = null;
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
          id={isAdd ? null : (ivt.fontSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              setFormModalOpen(false);
              ivt.fontSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const ivt = draft.property.individuation_text!;

              ivt.fontSelectCategory!.value = id;
              ivt.fontSelectCategory!.selectID = null;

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

  const individuation_text = useLayerPropertyFields("individuation_text", [
    "presuffixAuto",
    "frontText",
    "suffixText",
  ])!;
  const editLayerDraft = useLayerEdit();

  return (
    <Form.Item>
      <Switch
        checked={individuation_text.presuffixAuto}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const individuation_text = draft.property.individuation_text!;

            individuation_text.presuffixAuto = value;
            recomputeTextLayout(draft);
          });
        }}
        label={editorT("启用前后缀")}
      />
      {individuation_text.presuffixAuto && (
        <div className={clsx(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("前缀:")}>
            <Input
              value={individuation_text.frontText}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const individuation_text = draft.property.individuation_text!;

                  individuation_text.frontText = e.target.value;
                  recomputeTextLayout(draft);
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("后缀:")}>
            <Input
              value={individuation_text.suffixText}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const individuation_text = draft.property.individuation_text!;

                  individuation_text.suffixText = e.target.value;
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

function PriceControl() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const ivt = useLayerPropertyFields("individuation_text", [
    "characterFreeLimit",
    "characterPrice",
    "priceOn",
  ])!;

  return (
    <Form.Item>
      <Switch
        checked={ivt.priceOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const ivt = draft.property.individuation_text!;

            ivt.priceOn = value;
          });
        }}
        label={editorT("启用定制费用")}
      />
      {ivt.priceOn && (
        <div className={clsx(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("免费字符")}>
            <InputNumber
              style={{ width: "100%" }}
              suffix={<span className={"text-gray-500"}>{editorT("个")}</span>}
              maxLength={3}
              min={0}
              precision={0}
              value={ivt.characterFreeLimit ?? 0}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.characterFreeLimit = value ?? 0;
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("超出费用")}>
            <InputNumber
              style={{ width: "100%" }}
              suffix={<span className={"text-gray-500"}>{editorT("/字")}</span>}
              max={99999.99}
              min={0}
              precision={2}
              value={ivt.characterPrice ?? 0}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const ivt = draft.property.individuation_text!;

                  ivt.characterPrice = value ?? 0;
                });
              }}
            />
          </Form.Item>
        </div>
      )}
    </Form.Item>
  );
}

function TextPersonalTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_text?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        aria-label={editorT("选项标题")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const ivt = draft.property.individuation_text!;

            ivt.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}

function TextPersonalPlaceholder() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_text?.placeholder);
  return (
    <Form.Item label={editorT("提示文字:")}>
      <Input
        aria-label={editorT("提示文字")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const ivt = draft.property.individuation_text!;

            ivt.placeholder = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}

function TextPersonalRemark() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_text?.remark);
  return (
    <Form.Item label={editorT("输入说明:")}>
      <Input.TextArea
        aria-label={editorT("输入说明")}
        value={value}
        onChange={(e) =>
          editLayerDraft((draft) => {
            draft.property.individuation_text!.remark = e.target.value;
          })
        }
      />
    </Form.Item>
  );
}
const MemoAffixControl = memo(AffixControl);
const MemoColorControl = memo(ColorControl);
const MemoFontControl = memo(FontControl);
const MemoPriceControl = memo(PriceControl);
