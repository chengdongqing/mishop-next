import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerPropertyFields } from "../use-layer-edit";
import { useResourceEdit } from "../use-layer-edit";
import { useLayerEdit } from "../use-layer-edit";
import {
  selectCurrentLayer,
  selectLayers,
  useEditor,
} from "@pod/contexts/artwork/ArtworkEditorContext";
const ColorPickerTipsPng = "/pod-assets/artwork-editor/color-picker_tips.png";
import { LazyContainer } from "@pod/components";
import { ColorOption } from "@pod/enums/layer";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchColorCategories } from "@pod/services/color";
import { fetchRelationResource } from "@pod/services/common";
import { fetchFontCategories } from "@pod/services/font";
import {
  CalendarOutlined,
  DeploymentUnitOutlined,
  LinkOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Collapse, Divider, Form, Input, Radio, Select, Space, Tooltip } from "antd";
import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import ConditionSettings from "../condition-settings";
import ImageGroup from "../image-group";
import AddButton from "../resource-edits/add-button";
import ColorFormModal from "../resource-edits/color-form";
import EditButton from "../resource-edits/edit-button";
import FontFormModal from "../resource-edits/font-form";
import Switch from "../switch";
import DateSelection from "./date-selection";
import IconSelection from "./icon-selection";
import LocaleSelection from "./locale-selection";
import { resetCalendarLayerState } from "./reset";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

function ColorControl() {
  const editorT = useEditorT();

  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  const calendar = useLayerPropertyFields("calendar", [
    "colorOption",
    "colorSelectCategory",
    "colorTitle",
    "inputColorChangeOn",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const calendar = draft.property.calendar!;

      if (!calendar.colorOption) {
        calendar!.colorOption = 2;
      }
      if (!calendar.colorSelectCategory) {
        calendar!.colorSelectCategory = {};
      }
    });
  }, [calendar.colorSelectCategory]);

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
      if (calendar.colorSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.COLOR, calendar.colorSelectCategory.value))
          .data?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === calendar.colorSelectCategory?.value &&
              item.category_type === ResourceCategory.COLOR_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [calendar.colorSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return colorCategories?.find((item) => item.id === calendar.colorSelectCategory?.value)?.name;
  }, [colorCategories, calendar.colorSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        checked={calendar.inputColorChangeOn}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const calendar = draft.property.calendar!;

            calendar!.inputColorChangeOn = value;
          });
        }}
        label={editorT("允许用户更改颜色")}
      />
      {calendar.inputColorChangeOn && (
        <div className={classNames(styles.insetPanel)} style={{ marginTop: "10px" }}>
          <Form.Item label={editorT("颜色选项:")}>
            <Radio.Group
              value={calendar.colorOption}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;

                  calendar.colorOption = e.target.value;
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
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={calendar.colorTitle || ""}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;

                  calendar.colorTitle = e.target.value;
                });
              }}
              placeholder=""
            />
          </Form.Item>
          {calendar.colorOption === ColorOption.COLOR_CATEGORY && (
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
                  value={calendar.colorSelectCategory?.value}
                  options={colorCategories}
                  fieldNames={{ label: "name", value: "id" }}
                  onChange={(value) => {
                    editLayerDraft((draft) => {
                      const calendar = draft.property.calendar!;

                      calendar.colorSelectCategory!.value = value;
                      calendar.colorSelectCategory!.selectID = null;
                    });
                  }}
                />

                {calendar.colorSelectCategory?.value && (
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
                    value={calendar.colorSelectCategory?.selectID}
                    onChange={(value) => {
                      editLayerDraft((draft) => {
                        const calendar = draft.property.calendar!;

                        calendar.colorSelectCategory!.selectID = value;
                      });
                    }}
                  />
                  {!!calendar.colorSelectCategory?.selectID && (
                    <div className={"mt-5 text-center"}>
                      <MiniButton
                        onClick={() => {
                          editLayerDraft((draft) => {
                            const calendar = draft.property.calendar!;

                            calendar.colorSelectCategory!.selectID = null;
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
          id={isAdd ? null : (calendar.colorSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const calendar = draft.property.calendar!;

              setFormModalOpen(false);
              calendar.colorSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const calendar = draft.property.calendar!;

              calendar.colorSelectCategory!.value = id;
              calendar.colorSelectCategory!.selectID = null;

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

  const calendar = useLayerPropertyFields("calendar", [
    "fontSelectCategory",
    "fontTitle",
    "inputFontChangeOn",
  ])!;

  useEffect(() => {
    editLayerDraft((draft) => {
      const calendar = draft.property.calendar!;

      if (!calendar.fontSelectCategory) {
        calendar.fontSelectCategory = {};
      }
    });
  }, [calendar.fontSelectCategory]);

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
      if (calendar.fontSelectCategory?.value) {
        return (await fetchRelationResource(ResourceType.FONT, calendar.fontSelectCategory?.value))
          .data?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === calendar.fontSelectCategory?.value &&
              item.category_type === ResourceCategory.FONT_CATEGORY
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [calendar.fontSelectCategory?.value],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return fontCategories?.find((item) => item.id === calendar.fontSelectCategory?.value)?.name;
  }, [fontCategories, calendar.fontSelectCategory?.value]);

  return (
    <Form.Item>
      <Switch
        label={editorT("允许用户更改字体")}
        checked={calendar.inputFontChangeOn}
        onChange={(value) =>
          editLayerDraft((draft) => {
            const calendar = draft.property.calendar!;
            calendar.inputFontChangeOn = value;
          })
        }
      />
      {calendar.inputFontChangeOn && (
        <div className={classNames(styles.insetPanel)} style={{ marginTop: "10px" }}>
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={calendar.fontTitle || ""}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;

                  calendar.fontTitle = e.target.value;
                });
              }}
              placeholder=""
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
              value={calendar.fontSelectCategory?.value}
              options={fontCategories}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;

                  calendar.fontSelectCategory!.value = value;
                  calendar.fontSelectCategory!.selectID = null;
                });
              }}
            />

            {calendar.fontSelectCategory?.value && (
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
                value={calendar.fontSelectCategory?.selectID}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const calendar = draft.property.calendar!;

                    calendar.fontSelectCategory!.selectID = value;
                  });
                }}
              />
              {!!calendar.fontSelectCategory?.selectID && (
                <div className={"mt-5 text-center"}>
                  <MiniButton
                    onClick={() => {
                      editLayerDraft((draft) => {
                        const calendar = draft.property.calendar!;

                        calendar.fontSelectCategory!.selectID = null;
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
          id={isAdd ? null : (calendar.fontSelectCategory?.value ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const calendar = draft.property.calendar!;

              setFormModalOpen(false);
              calendar.fontSelectCategory!.selectID = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const calendar = draft.property.calendar!;

              calendar.fontSelectCategory!.value = id;
              calendar.fontSelectCategory!.selectID = null;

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

export function CalendarLayerCollapse() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const currentLayer = useEditor(selectCurrentLayer);
  const calendar = currentLayer?.property?.calendar ?? {};

  const baseItems = [
    {
      key: 1,
      label: (
        <Space>
          <CalendarOutlined />
          {editorT("基础设置")}
        </Space>
      ),
      children: (
        <Form layout="vertical" size={"large"}>
          <Form.Item label={editorT("日历图层选项:")}>
            <Radio.Group
              value={calendar.option}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;
                  const currentLayer = draft;

                  const newValue = e.target.value;

                  if (newValue === 2) {
                    resetCalendarLayerState(calendar, true);

                    if (calendar) {
                      calendar.locale = undefined;
                    }
                  }
                  // 如果从"与另一层共享"切换到"创建一个新选项"，清除共享关系
                  else if (calendar.option === 2 && newValue === 1) {
                    if (currentLayer?.property?.anotherLayer) {
                      currentLayer.property.anotherLayer.layer = undefined;
                    }
                  }

                  calendar!.option = newValue;
                });
              }}
            >
              <Space direction="vertical" size={4}>
                <Radio value={1}>
                  {editorT("创建一个新选项")}{" "}
                  <Tooltip title={editorT("在表单中添加一个新的选项，不与其它图层关联")}>
                    <QuestionCircleOutlined className={styles.helpIcon} />
                  </Tooltip>
                </Radio>
                <Radio value={2}>
                  {editorT("与另一层共享")}{" "}
                  <Tooltip
                    title={editorT(
                      "共享另一个日历图层的日期、语言、图标等设置，但文本颜色、描边和阴影将保持独立。源图层的布局和内容更改会应用到此图层。",
                    )}
                  >
                    <QuestionCircleOutlined className={styles.helpIcon} />
                  </Tooltip>
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>

          <DateSelection />

          {calendar.option !== 2 && (
            <>
              <Divider style={{ margin: "4px 0" }} />
              <div>
                <LocaleSelection />
              </div>
              <Form.Item label={editorT("一周的第一天:")}>
                <Radio.Group
                  onChange={(e) => {
                    editLayerDraft((draft) => {
                      const currentLayer = draft;

                      currentLayer!.property.calendar!.firstDayOfWeek = e.target.value;
                    });
                  }}
                  value={currentLayer?.property.calendar!.firstDayOfWeek}
                >
                  <Space direction="vertical" size={4}>
                    <Radio value={0}>{editorT("星期一")}</Radio>
                    <Radio value={1}>{editorT("星期日")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
              <Form.Item label={editorT("显示星期名称:")}>
                <Radio.Group
                  value={calendar.weekdayDisplayType}
                  onChange={(e) => {
                    editLayerDraft((draft) => {
                      const calendar = draft.property.calendar!;

                      calendar!.weekdayDisplayType = e.target.value;
                    });
                  }}
                >
                  <Space direction="vertical" size={4}>
                    <Radio value={0}>{editorT('缩写 (如: "日")')}</Radio>
                    <Radio value={1}>{editorT('短格式(如: "周日")')}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
              <Form.Item label={editorT("显示文本大小写:")}>
                <Radio.Group
                  value={calendar.textCase}
                  onChange={(e) => {
                    editLayerDraft((draft) => {
                      const calendar = draft.property.calendar!;

                      calendar!.textCase = e.target.value;
                    });
                  }}
                >
                  <Space direction="vertical" size={4}>
                    <Radio value={0}>{editorT("大写")}</Radio>
                    <Radio value={2}>{editorT("小写")}</Radio>
                    <Radio value={1}>{editorT("单词首字母大写")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
            </>
          )}
        </Form>
      ),
    },
  ];

  const personalizationItem = {
    key: 2,
    label: (
      <Space>
        <SettingOutlined />
        {editorT("个性化设置")}
      </Space>
    ),
    children: (
      <Form layout={"vertical"} size={"large"}>
        <Space direction="vertical" style={{ width: "100%" }} size="small">
          {calendar.option !== 2 && (
            <>
              <Form.Item>
                <Space direction="vertical" size={5}>
                  <Switch
                    checked={calendar.layerToggleOn}
                    onChange={(value) => {
                      editLayerDraft((draft) => {
                        const calendar = draft.property.calendar!;

                        calendar!.layerToggleOn = value;
                      });
                    }}
                    label={editorT("添加一个开关来控制此图层的显示")}
                  />
                  {calendar.layerToggleOn && (
                    <Switch
                      checked={calendar.layerDefaultEnable}
                      onChange={(value) => {
                        editLayerDraft((draft) => {
                          const calendar = draft.property.calendar!;

                          calendar!.layerDefaultEnable = value;
                        });
                      }}
                      label={editorT("默认开启")}
                    />
                  )}
                </Space>
              </Form.Item>
              <Form.Item label={editorT("个性化设置")}>
                <Radio.Group
                  value={calendar.personalization}
                  onChange={(e) => {
                    editLayerDraft((draft) => {
                      const calendar = draft.property.calendar!;

                      const newValue = e.target.value;

                      // 如果从启用个性化切换到关闭个性化，重置相关数据
                      if (calendar.personalization === 1 && newValue === 0) {
                        resetCalendarLayerState(calendar);
                      }

                      calendar!.personalization = newValue;
                    });
                  }}
                >
                  <Space direction="vertical" size={4}>
                    <Radio value={0}>{editorT("关闭个性化")}</Radio>
                    <Radio value={1}>{editorT("启用个性化")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
              {calendar.personalization === 1 && (
                <Form.Item label={editorT("选项标题:")}>
                  <Input
                    value={calendar.title}
                    onChange={(e) => {
                      editLayerDraft((draft) => {
                        const calendar = draft.property.calendar!;

                        calendar!.title = e.target.value;
                      });
                    }}
                  />
                </Form.Item>
              )}
              {calendar.personalization === 1 && currentLayer && (
                <>
                  <ColorControl />
                  <FontControl />
                  <Form.Item>
                    <Switch
                      checked={calendar.highlightEnabled}
                      onChange={(value) => {
                        editLayerDraft((draft) => {
                          const calendar = draft.property.calendar!;

                          calendar.highlightEnabled = value;
                        });
                      }}
                      label={editorT("启用图标标记")}
                    />
                    {calendar.highlightEnabled && <IconSelection layer={currentLayer} />}
                  </Form.Item>
                  <Form.Item>
                    <Switch
                      checked={calendar.requiredOn}
                      onChange={(value) => {
                        editLayerDraft((draft) => {
                          const calendar = draft.property.calendar!;

                          calendar.requiredOn = value;
                        });
                      }}
                      label={editorT("此选项是否必填")}
                      tooltip={editorT("开启后，用户将必须选择此项")}
                    />
                  </Form.Item>
                </>
              )}
            </>
          )}
        </Space>
      </Form>
    ),
  };

  const conditionItem = {
    key: 3,
    label: (
      <Space>
        <DeploymentUnitOutlined />
        {editorT("条件设置")}
      </Space>
    ),
    children: <ConditionSettings />,
  };

  // 当选择"与另一层共享"时，添加共享设置面板
  const sharedItems =
    calendar.option === 2
      ? [
          {
            key: 4,
            label: (
              <Space>
                <LinkOutlined />
                {editorT("共享设置")}
              </Space>
            ),
            children: <SharedSettings />,
          },
        ]
      : [];

  // 根据是否是共享模式决定要显示哪些面板
  const updatedItems = [...baseItems];

  // 如果不是共享模式，添加个性化设置和条件设置面板
  if (calendar.option !== 2) {
    updatedItems.push(personalizationItem, conditionItem);
  }

  // 如果是共享模式，添加共享设置面板
  if (calendar.option === 2) {
    updatedItems.push(...sharedItems);
  }

  return (
    <Collapse
      ghost
      defaultActiveKey={[1, 2]}
      items={updatedItems}
      expandIconPosition={"end"}
      className={styles.collapse}
    />
  );
}

function SharedSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const currentLayerId = useEditor((state) => state.currentLayerId);
  const layers = useEditor(selectLayers);
  const currentLayer = useEditor(selectCurrentLayer);
  const property = currentLayer?.property ?? {};

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.anotherLayer) {
        property.anotherLayer = {};
      }
    });
  }, [property.anotherLayer]);

  // 可选图层
  const filteredLayers = useMemo(() => {
    return layers.filter((item) => {
      // 检查是否为日历图层
      const isCalendarLayer = item.type === "calendar";
      // 排除当前图层
      const isNotCurrentLayer = item.id !== currentLayerId;
      // 检查是否开启了个性化设置
      const hasPersonalization = item.property?.calendar?.personalization === 1;
      // 检查是否选择了"与另一层共享"选项
      const isNotShared = item.property?.calendar?.option !== 2;

      return isCalendarLayer && isNotCurrentLayer && hasPersonalization && isNotShared;
    });
  }, [layers, currentLayerId]);

  return (
    <Form layout={"vertical"} size={"large"} style={{ marginBottom: 0 }}>
      <Form.Item label={editorT("选择共享的日历图层:")} required>
        <Select
          allowClear
          placeholder={editorT("选择共享的图层")}
          options={filteredLayers}
          fieldNames={{ label: "title", value: "layer_id" }}
          value={property?.anotherLayer?.layer}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const property = draft.property;

              property.anotherLayer!.layer = value;
            });
          }}
        />
      </Form.Item>
    </Form>
  );
}
