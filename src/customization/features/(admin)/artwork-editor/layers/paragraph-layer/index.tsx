import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";

import { UploadInput } from "@pod/components";
import { ParagraphLayer } from "@pod/layers";
import { BranchesOutlined, DeploymentUnitOutlined, SettingOutlined } from "@ant-design/icons";
import { Collapse, Form, Input, Radio, Space } from "antd";
import { useEffect } from "react";
import { FixedMaterialControl } from "../text-layer/material-settings";
import ConditionSettings from "../condition-settings";
import Switch from "../switch";
import PersonalizedSettings from "./personalized-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function ParagraphLayerCollapse() {
  return (
    <Collapse
      ghost
      expandIconPosition={"end"}
      defaultActiveKey={[1, 2, 4]}
      className={styles.collapse}
      items={items}
    />
  );
}

const items = [
  {
    key: 4,
    label: (
      <Space>
        <EditorLabel phrase="图形材质" />
      </Space>
    ),
    children: <FixedMaterialControl />,
  },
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
        <DeploymentUnitOutlined />
        <EditorLabel phrase="条件设置" />
      </Space>
    ),
    children: <ConditionSettings />,
  },
];

function BasicSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const exists = useLayerValue((layer) => !!layer?.property.base_paragraph);
  const bp = useLayerPropertyFields("base_paragraph", [
    "verticalAlign",
    "backgroundEnabled",
    "backgroundUrl",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.base_paragraph) {
        property.base_paragraph = {
          text: ParagraphLayer.DefaultParagraph,
        };
      }
    });
  }, [exists, editLayerDraft]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <ParagraphDefaultInput />
      <Form.Item label={editorT("垂直对齐方式:")}>
        <Radio.Group
          value={bp?.verticalAlign ?? "middle"}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_paragraph!;

              bp!.verticalAlign = e.target.value;
            });
          }}
        >
          <Space orientation={"vertical"} size={4}>
            <Radio value={"middle"}>{editorT("居中对齐")}</Radio>
            <Radio value={"top"}>{editorT("顶部对齐")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      <Form.Item>
        <Switch
          style={{ margin: "10px 0" }}
          checked={bp?.backgroundEnabled}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const bp = draft.property.base_paragraph!;

              bp!.backgroundEnabled = value;
            });
          }}
          label={editorT("启用文本背景")}
        />
        {bp?.backgroundEnabled && (
          <div className={styles.insetPanel}>
            <div style={{ marginBottom: "6px", fontWeight: "bold" }}>
              {editorT("默认背景图片:")}
            </div>
            <UploadInput
              value={bp.backgroundUrl}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const bp = draft.property.base_paragraph!;

                  bp!.backgroundUrl = value;
                });
              }}
            />
          </div>
        )}
      </Form.Item>
    </Form>
  );
}

function ParagraphDefaultInput() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.base_paragraph?.text);
  return (
    <Form.Item label={editorT("默认文本:")}>
      <Input.TextArea
        aria-label={editorT("默认文本")}
        autoSize={{ minRows: 3 }}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const bp = draft.property.base_paragraph!;
            const tools = draft.tools;

            const { value } = e.target;
            bp!.text = value;
            tools.text = value;

            recomputeTextLayout(draft);
          });
        }}
      />
    </Form.Item>
  );
}
