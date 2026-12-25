import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";

import { Form, Radio } from "antd";
import { useEffect } from "react";
import AdvancedPrecondition from "./advanced-precondition";
import BasicPrecondition from "./basic-precondition";

export default function ConditionSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const condition = useLayerValue((layer) => layer?.property.condition);

  // 填充默认值
  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.condition) {
        property.condition = {};
      }
    });
  }, [condition, editLayerDraft]);
  useEffect(() => {
    editLayerDraft((draft) => {
      const condition = draft.property.condition!;

      if (!condition) {
        return;
      }
      if (!condition.type) {
        condition.type = 1;
      }

      if (!condition.layer) {
        condition.layer = {
          valueTargetIds: [],
        };
      }
      if (!condition.layers) {
        condition.layers = { action: "show", options: [] };
      } else {
        if (!Array.isArray(condition.layers.options)) condition.layers.options = [];
        if (!["show", "hide"].includes(condition.layers.action)) condition.layers.action = "show";
      }
    });
  }, [condition]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item>
        <Radio.Group
          value={condition?.type}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const condition = draft.property.condition!;

              condition!.type = e.target.value;
            });
          }}
        >
          <Radio value={1}>{editorT("基础设置")}</Radio>
          <Radio value={2}>{editorT("高级设置")}</Radio>
        </Radio.Group>
      </Form.Item>

      {condition && (
        <>
          {condition.type === 1
            ? condition?.layer && <BasicPrecondition />
            : condition?.layers && <AdvancedPrecondition />}
        </>
      )}
    </Form>
  );
}
