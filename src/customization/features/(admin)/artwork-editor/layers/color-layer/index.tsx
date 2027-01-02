import { useEditorT, EditorLabel } from "@/i18n/admin/editor-client";

import { DeploymentUnitOutlined, SettingOutlined } from "@ant-design/icons";
import { Collapse, Form, Select, Space } from "antd";
import { FixedMaterialControl } from "../text-layer/material-settings";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";
import type { ShapeKind } from "render-lattice/core";
import ConditionSettings from "../condition-settings";
import PersonalizedSettings from "./personalized-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function ColorLayerCollapse() {
  return (
    <Collapse
      ghost
      items={items}
      defaultActiveKey={[1, 3]}
      expandIconPosition={"end"}
      className={styles.collapse}
    />
  );
}

function SurfaceSettings() {
  const t = useEditorT(),
    edit = useLayerEdit(),
    shape = useLayerValue((layer) => layer?.tools.shapeKind ?? "rect");
  return (
    <>
      <Form layout="vertical" size="large">
        <Form.Item label={t("色板形状")}>
          <Select
            value={shape}
            options={(
              [
                { value: "rect", label: "矩形" },
                { value: "circle", label: "圆形" },
                { value: "ellipse", label: "椭圆" },
                { value: "triangle", label: "三角形" },
                { value: "star", label: "星形" },
                { value: "heart", label: "心形" },
                { value: "polygon", label: "多边形" },
              ] as const
            ).map((x) => ({ value: x.value, label: t(x.label as Parameters<typeof t>[0]) }))}
            onChange={(shapeKind: ShapeKind) =>
              edit((layer) => {
                layer.tools.shapeKind = shapeKind;
              })
            }
          />
        </Form.Item>
      </Form>
      <FixedMaterialControl />
    </>
  );
}
const items = [
  {
    key: 3,
    label: (
      <Space>
        <EditorLabel phrase="图形材质" />
      </Space>
    ),
    children: <SurfaceSettings />,
  },
  {
    key: 1,
    label: (
      <Space>
        <SettingOutlined />
        <EditorLabel phrase="个性化设置" />
      </Space>
    ),
    children: <PersonalizedSettings />,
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
