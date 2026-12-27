import SegmentedControl from "@/components/ui/segmented-control";
import { useEditorT } from "@/i18n/admin/editor-client";
import { wouldCreateConditionCycle } from "@pod/utils/artwork/condition-engine";
import { useConditionChoices } from "./use-condition-choices";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";
import { useShallow } from "zustand/react/shallow";
import { selectLayers, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";

import { IArtworkLayer, ILayerConditionOption } from "@pod/types/artwork";

import { generateId } from "@pod/utils/common";
import { CloseOutlined, LoadingOutlined, PlusOutlined } from "@ant-design/icons";

import { Button, ConfigProvider, Form, Input, Radio, Row, Select, Space, Spin } from "antd";
import { useLayoutEffect, useMemo } from "react";
import { Action } from "../../layer-bar/layer-tree/components";
import ImageGroup from "../image-group";
import Switch from "../switch";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function AdvancedPrecondition() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  function editCondition(
    recipe: (
      condition: NonNullable<NonNullable<IArtworkLayer["property"]["condition"]>["layers"]>,
    ) => void,
  ) {
    editLayerDraft((draft) => {
      const condition = draft.property.condition?.layers;
      if (condition) recipe(condition);
    });
  }
  const currentLayerId = useEditor((state) => state.currentLayerId);
  const editedLayerId = useLayerValue((layer) => layer?.layer_id) ?? 0;
  const layers = useEditor(
    useShallow((state) => selectLayers(state).filter((layer) => layer.id !== state.currentLayerId)),
  );
  const condition = useLayerValue((layer) => layer?.property.condition?.layers)!;

  // 可选图层
  const availableLayers = useMemo(() => {
    return layers.filter((layer) => {
      // 过滤当前图层
      if (
        layer.id === currentLayerId ||
        wouldCreateConditionCycle(layers, editedLayerId, layer.layer_id)
      ) {
        return false;
      }

      // 过滤日历图层
      if (layer.type === "calendar") {
        return false;
      }

      const { property } = layer;

      switch (layer.type) {
        case LayerType.IMAGE:
          if (
            ![ImageLayerOption.CLIPART, ImageLayerOption.CLIPART_GROUP].includes(
              property.individuation_image?.option ?? ImageLayerOption.NO,
            )
          ) {
            return false;
          }
          break;
        case LayerType.OPTION:
          if (!property.base_option?.category?.value) {
            return false;
          }
          break;
        case LayerType.PRODUCT:
          if (!property.base_product?.category?.value) {
            return false;
          }
          break;
        case LayerType.COLOR:
          if (
            property.base_color?.option !== 1 ||
            property.base_color?.colorOption !== 1 ||
            !property.base_color?.colorSelectCategory?.value
          ) {
            return false;
          }
          break;
        case LayerType.TEXT:
          if (property.individuation_text?.option !== 1) {
            return false;
          }
          break;
        case LayerType.PARAGRAPH:
          if (property.individuation_paragraph?.option !== 1) {
            return false;
          }
          break;
        case LayerType.GROUP:
        case LayerType.MUSIC:
          return false;
      }

      return true;
    });
  }, [layers, currentLayerId, editedLayerId]);

  useLayoutEffect(() => {
    if (!condition.options.length) {
      handleAdd();
    }
  }, [condition]);

  function handleAdd() {
    editCondition((condition) => {
      condition.options.push({ id: generateId(), combination_operator: "and" });
    });
  }

  function handleRemove(index: number) {
    editCondition((condition) => {
      condition.options.splice(index, 1);
    });
  }

  return (
    <ConfigProvider
      theme={{
        components: {
          Radio: {
            buttonColor: "#000",
          },
        },
      }}
    >
      <Form.Item>
        <Form.Item>
          <Form.Item>
            <Space>
              <SegmentedControl
                as={Radio.Group}
                size={"middle"}
                buttonStyle={"solid"}
                value={condition.action}
                onChange={(e) => {
                  editCondition((condition) => {
                    condition.action = e.target.value;
                  });
                }}
              >
                <Radio.Button value={"show"}>{editorT("显示")}</Radio.Button>
                <Radio.Button value={"hide"}>{editorT("隐藏")}</Radio.Button>
              </SegmentedControl>
              {editorT("此图层")}
            </Space>
          </Form.Item>
          {condition.options.map((item, index) => (
            <ConditionItem
              key={item.id}
              availableLayers={availableLayers}
              condition={item}
              isFirst={index === 0}
              onRemove={() => handleRemove(index)}
            />
          ))}
        </Form.Item>

        <p style={{ color: "#bbb", fontSize: "12px" }}>
          {editorT("条件按从上到下的顺序计算；引用不可用时，该条件不成立。")}
        </p>
        <Button type={"primary"} size={"middle"} icon={<PlusOutlined />} onClick={handleAdd}>
          {editorT("添加")}
        </Button>
      </Form.Item>
    </ConfigProvider>
  );
}

function ConditionItem({
  availableLayers,
  condition,
  isFirst,
  onRemove,
}: {
  availableLayers: IArtworkLayer[];
  condition: ILayerConditionOption;
  isFirst: boolean;
  onRemove: () => void;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  function editCondition(recipe: (condition: ILayerConditionOption) => void) {
    editLayerDraft((draft) => {
      const item = draft.property.condition?.layers?.options.find(
        (option) => option.id === condition.id,
      );
      if (item) recipe(item);
    });
  }
  // 查询目标图层
  const targetLayer = useMemo(() => {
    return availableLayers.find((item) => {
      return item.layer_id === condition.watch_option;
    });
  }, [availableLayers, condition.watch_option]);

  // 设置默认值
  function setDefaultValue(targetLayer: IArtworkLayer, condition: ILayerConditionOption) {
    if (targetLayer) {
      if (
        [LayerType.IMAGE, LayerType.OPTION, LayerType.PRODUCT, LayerType.COLOR].includes(
          targetLayer.type,
        )
      ) {
        condition.desired_value = [];
      } else {
        condition.desired_value = "";
      }
    }
  }

  const { resources, categories, loading, choices } = useConditionChoices(targetLayer);
  const invalidValues =
    choices &&
    Array.isArray(condition.desired_value) &&
    condition.desired_value[0] !== -1 &&
    condition.desired_value.some((id) => !choices.some((choice) => choice.id === id));

  return (
    <Form.Item>
      {!isFirst && (
        <Form.Item>
          <SegmentedControl
            as={Radio.Group}
            size={"middle"}
            buttonStyle={"solid"}
            value={condition.combination_operator}
            onChange={(e) => {
              editCondition((condition) => {
                condition.combination_operator = e.target.value;
              });
            }}
          >
            <Radio.Button value={"and"}>{editorT("并且")}</Radio.Button>
            <Radio.Button value={"or"}>{editorT("或者")}</Radio.Button>
          </SegmentedControl>
        </Form.Item>
      )}

      <Spin
        indicator={<LoadingOutlined style={{ fontSize: 24, color: "var(--color-primary)" }} spin />}
        spinning={loading}
      >
        <Row
          wrap={false}
          align={"middle"}
          justify={"space-between"}
          style={{
            backgroundColor: "var(--editor-subtle)",
            padding: "8px",
            overflow: "hidden",
          }}
        >
          <Space direction={"vertical"} style={{ flex: 1, overflow: "hidden" }}>
            <Space className={styles.advancedCondition}>
              <div style={{ whiteSpace: "nowrap" }}>{editorT("当图层")}</div>
              <Select
                allowClear
                showSearch
                optionFilterProp={"title"}
                options={availableLayers}
                fieldNames={{ label: "title", value: "layer_id" }}
                value={condition.watch_option}
                onChange={(value) => {
                  editCondition((condition) => {
                    condition.watch_option = value;

                    if (value) {
                      const targetLayer = availableLayers.find((item) => {
                        return item.layer_id === value;
                      });
                      if (targetLayer) {
                        setDefaultValue(targetLayer, condition);

                        // valueType在导入导出时会有用
                        condition.valueType = targetLayer.type;
                      }
                    } else {
                      condition.desired_value = undefined;
                      condition.valueType = undefined;
                    }
                  });
                }}
              />
            </Space>
            {!!condition.watch_option && !targetLayer && (
              <p role="alert" style={{ color: "#ffbb96" }}>
                {editorT("引用图层不存在、不可用或形成循环依赖，请重新选择。")}
              </p>
            )}
            {invalidValues && (
              <p role="alert" style={{ color: "#ffbb96" }}>
                {editorT("部分选项已失效，请重新选择。")}
              </p>
            )}
            {targetLayer &&
              ([LayerType.IMAGE, LayerType.OPTION, LayerType.PRODUCT, LayerType.COLOR].includes(
                targetLayer?.type,
              ) ? (
                <Space className={styles.advancedCondition}>
                  <div style={{ whiteSpace: "nowrap" }}>{editorT("选择了")}</div>
                  <Space direction={"vertical"} style={{ width: "100%" }}>
                    {Array.isArray(condition.desired_value) &&
                      condition.desired_value[0] !== -1 && (
                        <>
                          {targetLayer?.type === LayerType.OPTION ||
                          (targetLayer?.type === LayerType.IMAGE &&
                            targetLayer?.property?.individuation_image?.option ===
                              ImageLayerOption.CLIPART_GROUP) ? (
                            <Select
                              allowClear
                              mode={"multiple"}
                              placeholder={editorT("请选择")}
                              options={(targetLayer?.type === LayerType.OPTION
                                ? resources
                                : categories
                              )?.map(({ id, name }) => ({ id, name }))}
                              fieldNames={{ label: "name", value: "id" }}
                              value={condition.desired_value}
                              onChange={(value) => {
                                editCondition((condition) => {
                                  condition.desired_value = value;
                                });
                              }}
                            />
                          ) : (
                            <ImageGroup
                              selectable
                              options={resources}
                              value={condition.desired_value}
                              onChange={(value) => {
                                editCondition((condition) => {
                                  condition.desired_value = value;
                                });
                              }}
                            />
                          )}
                        </>
                      )}

                    <Switch
                      checked={
                        Array.isArray(condition.desired_value) && condition.desired_value[0] === -1
                      }
                      onChange={() => {
                        editCondition((condition) => {
                          if (
                            Array.isArray(condition.desired_value) &&
                            condition.desired_value[0] === -1
                          ) {
                            condition.desired_value = [];
                          } else {
                            condition.desired_value = [-1];
                          }
                        });
                      }}
                      label={editorT("任意选项")}
                    />
                  </Space>
                </Space>
              ) : targetLayer?.type === LayerType.TEXT ? (
                <Space className={styles.advancedCondition}>
                  {editorT("输入了")}
                  <Input
                    value={condition.desired_value as string}
                    onChange={(e) => {
                      editCondition((condition) => {
                        condition.desired_value = e.target.value;
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                      }
                    }}
                  />
                </Space>
              ) : (
                <Space className={styles.advancedCondition}>
                  {editorT("输入了")}
                  <Input.TextArea
                    value={condition.desired_value as string}
                    onChange={(e) => {
                      editCondition((condition) => {
                        condition.desired_value = e.target.value;
                      });
                    }}
                  />
                </Space>
              ))}
          </Space>

          <Action style={{ marginLeft: "12px" }} onClick={onRemove}>
            <CloseOutlined />
          </Action>
        </Row>
      </Spin>
    </Form.Item>
  );
}
