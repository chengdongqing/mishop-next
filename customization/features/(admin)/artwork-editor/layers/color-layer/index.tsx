import { EditorLabel } from "@/i18n/admin/editor-client";

import { DeploymentUnitOutlined, SettingOutlined } from "@ant-design/icons";
import { Collapse, Space } from "antd";
import ConditionSettings from "../condition-settings";
import PersonalizedSettings from "./personalized-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function ColorLayerCollapse() {
  return (
    <Collapse
      ghost
      items={items}
      defaultActiveKey={[1]}
      expandIconPosition={"end"}
      className={styles.collapse}
    />
  );
}

const items = [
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
