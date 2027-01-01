import { MaterialSettings } from "./material-settings";
import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useShallow } from "zustand/react/shallow";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import {
  selectCurrentLayer,
  selectLayers,
  useEditor,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { UploadInput } from "@pod/components";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import { TextLayer } from "@pod/layers";
import { LayerSelect } from "@pod/features/(admin)/artwork-editor/layers/music-layer";

import { copyText } from "@pod/utils/text";
import {
  BranchesOutlined,
  CopyOutlined,
  DeploymentUnitOutlined,
  LinkOutlined,
  QuestionCircleOutlined,
  SearchOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { App, Collapse, Form, Input, Popover, Radio, Select, Space, Tooltip } from "antd";
import clsx from "clsx";
import { ReactNode, useEffect, useMemo } from "react";
import ConditionSettings from "../condition-settings";
import Switch from "../switch";
import PersonalizedSettings from "./personalized-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function TextLayerCollapse() {
  const items = useCollapseItems();

  return (
    <Collapse
      ghost
      expandIconPosition={"end"}
      defaultActiveKey={[1, 2]}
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
        <BranchesOutlined />
        <EditorLabel phrase="基础设置" />
      </Space>
    ),
    children: <BasicSettings />,
  },
  {
    key: 2,
    label: (
      <Space>
        <SettingOutlined />
        <EditorLabel phrase="个性化设置" />
      </Space>
    ),
    children: <PersonalizedSettings />,
  },
  {
    key: 3,
    label: (
      <Space>
        <LinkOutlined />
        <EditorLabel phrase="共享设置" />
      </Space>
    ),
    children: <SharedSettings />,
  },
  {
    key: 4,
    label: (
      <Space>
        <DeploymentUnitOutlined />
        <EditorLabel phrase="条件设置" />
      </Space>
    ),
    children: <ConditionSettings />,
  },
];

function useCollapseItems() {
  const option = useLayerValue((layer) => layer?.property.base_text?.option);

  return useMemo(() => {
    const finalItems = Array.from(items);

    switch (option) {
      case 1:
        finalItems.splice(2, 1);
        break;
      case 2:
        finalItems.splice(1, 1);
        finalItems.splice(2, 1);
        break;
    }

    const insertAt = finalItems.findIndex((item) => item.key > 2);
    finalItems.splice(insertAt < 0 ? finalItems.length : insertAt, 0, {
      key: 5,
      label: <EditorLabel phrase="材质工艺" />,
      children: <MaterialSettings />,
    });
    return finalItems;
  }, [option]);
}

function BasicSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const exists = useLayerValue((layer) => !!layer?.property.base_text);
  const bt = useLayerPropertyFields("base_text", ["option"]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.base_text) {
        property.base_text = {
          text: TextLayer.DefaultText,
        };
      }
    });
  }, [exists, editLayerDraft]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <TextDefaultInput />
      <Form.Item label={editorT("文本选项:")}>
        <Radio.Group
          value={bt?.option}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const bt = draft.property.base_text!;
              const property = draft.property;

              bt!.option = e.target.value;
              if (e.target.value === 2) {
                property.individuation_text!.option = 0;
                property.individuation_text!.layerToggleOn = false;
              }

              // 清除前置条件
              if (property.condition?.layer) {
                property.condition = {};
              }

              recomputeTextLayout(draft);
            });
          }}
        >
          <Space orientation={"vertical"} size={4}>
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
                  "共享另一层的选项，包括个性化设置和条件设置。源图层修改后也会应用到此图层。",
                )}
              >
                <QuestionCircleOutlined className={styles.helpIcon} />
              </Tooltip>
            </Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      {bt?.option === 1 && (
        <>
          <Form.Item>
            <BackgroundSettings />
            <PopulateSettings />
          </Form.Item>
        </>
      )}
    </Form>
  );
}

function BackgroundSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const bt = useLayerPropertyFields("base_text", ["backgroundEnabled", "backgroundUrl"]);

  return (
    <>
      <Switch
        style={{ margin: "10px 0" }}
        checked={bt?.backgroundEnabled}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const bt = draft.property.base_text!;

            bt!.backgroundEnabled = value;
          });
        }}
        label={editorT("启用文本背景")}
      />
      {bt?.backgroundEnabled && (
        <div className={styles.insetPanel}>
          <div style={{ marginBottom: "6px", fontWeight: "bold" }}>{editorT("默认背景图片:")}</div>
          <UploadInput
            value={bt.backgroundUrl}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const bt = draft.property.base_text!;

                bt!.backgroundUrl = value;
              });
            }}
          />
        </div>
      )}
    </>
  );
}

function PopulateSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const bt = useLayerPropertyFields("base_text", [
    "populateEnabled",
    "populateLayerId",
    "populateValues",
  ]);

  const availableLayers = useEditor(
    useShallow((state) =>
      selectLayers(state).filter(
        (layer) =>
          layer.type === LayerType.IMAGE &&
          layer.property.individuation_image?.option === ImageLayerOption.MAP,
      ),
    ),
  );

  return (
    <>
      <Switch
        style={{ margin: "10px 0" }}
        checked={bt?.populateEnabled}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const bt = draft.property.base_text!;

            bt!.populateEnabled = value;
          });
        }}
        label={editorT("从其它图层填充值")}
      />
      {!!bt?.populateEnabled && (
        <div className={clsx(styles.insetPanel, "pb-[0]!")}>
          <p className={"mb-3 text-[12px] text-[rgb(118,118,118)]"}>
            {editorT("自动填充其它图层的值到当前字段")}
            <br />
            {editorT("(比如地图的位置信息回填...)")}
          </p>
          <Form.Item label={editorT("选择一个图层")}>
            <LayerSelect
              options={availableLayers}
              value={bt.populateLayerId}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const bt = draft.property.base_text!;

                  bt.populateLayerId = value;
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("插值表达式")}>
            <Input
              value={bt.populateValues}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const bt = draft.property.base_text!;

                  bt.populateValues = e.target.value;
                });
              }}
            />
            <div className={"flex justify-end pb-2"}>
              <Popover content={<SupportedValues />}>
                <button className={"cursor-pointer py-3 hover:opacity-80"}>
                  <SearchOutlined /> {editorT("查找插值表达式")}
                </button>
              </Popover>
            </div>
          </Form.Item>
        </div>
      )}
    </>
  );
}

const supportedValues: {
  expression: string;
  content: ReactNode;
}[] = [
  {
    expression: "{{lat}},{{lng}}",
    content: (
      <>
        <EditorLabel phrase="返回已选位置的" />
        <b>
          <EditorLabel phrase="纬度 & 经度" />
        </b>
        <EditorLabel phrase="以数字格式。" />
        <br />
        (21.0283271,105.8528432)
      </>
    ),
  },
  {
    expression: "{{lat:dd}}, {{lng:dd}}",
    content: (
      <>
        <EditorLabel phrase="返回已选位置的" />
        <b>
          <EditorLabel phrase="纬度 & 经度" />
        </b>
        <EditorLabel phrase="以“带小数的度”格式。" />
        <br />
        (21.0285°N, 105.8544°E)
      </>
    ),
  },
  {
    expression: "{{lat:dms}}, {{lng:dms}}",
    content: (
      <>
        <EditorLabel phrase="返回已选位置的" />
        <b>
          <EditorLabel phrase="纬度 & 经度" />
        </b>
        <EditorLabel phrase="以“度, 分, 秒”格式。" />
        <br />
        (21°01&apos;42.6&quot;N, 105°51&apos;15.9&quot;E)
      </>
    ),
  },
  {
    expression: "{{lat:dmm}}, {{lng:dmm}}",
    content: (
      <>
        <EditorLabel phrase="返回已选位置的" />
        <b>
          <EditorLabel phrase="纬度 & 经度" />
        </b>
        <EditorLabel phrase="以“度和带小数的分”格式。" />
        <br />
        (21°01.710&apos;N, 105°51.265&apos;E)
      </>
    ),
  },
  {
    expression: "{{name}}",
    content: (
      <>
        <EditorLabel phrase="返回用户输入的" />
        <b>
          <EditorLabel phrase="搜索关键词" />
        </b>
        。
        <br />
        (Central Park)
      </>
    ),
  },
  {
    expression: "{{place_name}}",
    content: (
      <>
        <EditorLabel phrase="返回已选位置的完整" />
        <b>
          <EditorLabel phrase="位置" />
        </b>
        <EditorLabel phrase="信息" />
        <br />. (Central Park, New York, New York 10005, United States)
      </>
    ),
  },
];

function SupportedValues() {
  const editorT = useEditorT();

  const { message } = App.useApp();

  return (
    <div className={"w-[576px] p-5"}>
      <h5 className={"mb-2 text-[20px] font-bold"}>{editorT("支持的插值表达式")}</h5>
      <p className={"mb-6 text-[rgb(108,117,125)]"}>
        {editorT("找到你需要的插值表达式，复制粘贴到“插值表达式”字段")}
      </p>
      <h6 className={"text-[16px]"}>{editorT("地图")}</h6>
      <ul className={"list-disc pl-[20px]"}>
        {supportedValues.map((value) => (
          <li key={value.expression} className={"leading-[25px]"}>
            <span className={"bg-[rgb(233,233,233)] px-1 text-[rgb(205,0,33)]"}>
              {value.expression}
            </span>
            <Tooltip title={editorT("复制到剪贴板")}>
              <button
                className={"mx-4 cursor-pointer text-[10px]"}
                onClick={async () => {
                  await copyText(value.expression);
                  message.success(editorT("已复制到剪贴板"));
                }}
              >
                <CopyOutlined />
              </button>
            </Tooltip>
            {value.content}
          </li>
        ))}
      </ul>
    </div>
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
      return (
        item.type === "text" &&
        item.id !== currentLayerId &&
        // 创建新选项的
        item.property.base_text?.option === 1 &&
        // 开启了个性化选项的
        item.property.individuation_text?.option === 1
      );
    });
  }, [layers, currentLayerId]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item label={editorT("选择共享的图层:")} required>
        <Select
          allowClear
          placeholder={editorT("请选择")}
          options={filteredLayers}
          fieldNames={{ label: "title", value: "layer_id" }}
          value={property.anotherLayer?.layer}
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

function TextDefaultInput() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.base_text?.text);
  return (
    <Form.Item label={editorT("默认文本:")}>
      <Input
        aria-label={editorT("默认文本")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const bt = draft.property.base_text!;
            const tools = draft.tools;

            const { value } = e.target;
            bt!.text = value;
            tools.text = value;

            recomputeTextLayout(draft);
          });
        }}
      />
    </Form.Item>
  );
}
