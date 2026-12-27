import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerPropertyFields } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { formatNumber } from "@pod/utils/format";
import { Form, InputNumber, Space, Switch } from "antd";
import { AutoScaleIcon } from "@/components/icons/customization/editor-toolbar";
import { toolbarClasses } from "../toolbar-classes";

export const AutoScaleControl = function AutoScaleControl() {
  const editorT = useEditorT();

  const edit = useLayerEdit();
  const baseText = useLayerPropertyFields("base_text", ["scaleOn", "fixedWidth"]);

  if (!baseText) {
    return null;
  }

  return (
    <EditorPopover
      content={
        <Form layout={"vertical"} size={"large"} style={{ width: "200px" }}>
          <Space style={{ marginBottom: "10px" }}>
            <Switch
              checked={!!baseText.scaleOn}
              aria-label={editorT("文本过长时自动缩放")}
              onChange={(value) => {
                edit((draft) => {
                  const baseText = draft.property.base_text!;
                  baseText.scaleOn = value;
                  draft.tools.__fontSize = undefined;
                  if (value && !baseText.fixedWidth) baseText.fixedWidth = 300;
                  recomputeTextLayout(draft);
                });
              }}
            />{" "}
            {editorT("文本过长时自动缩放")}
          </Space>
          {baseText.scaleOn && (
            <Form.Item label={editorT("文本容器的最大宽度:")} required>
              <InputNumber
                style={{ width: "100%" }}
                placeholder={editorT("请输入")}
                suffix="px"
                max={12000}
                min={10}
                aria-label={editorT("文本容器的最大宽度")}
                value={
                  typeof baseText.fixedWidth === "number" && Number.isFinite(baseText.fixedWidth)
                    ? formatNumber(baseText.fixedWidth)
                    : undefined
                }
                onChange={(value) => {
                  edit((draft) => {
                    draft.property.base_text!.fixedWidth = value || 0;
                    recomputeTextLayout(draft);
                  });
                }}
              />
            </Form.Item>
          )}
        </Form>
      }
    >
      <EditorButton title={editorT("自动缩放")}>
        <AutoScaleIcon />
        {baseText.scaleOn && <div className={toolbarClasses.textEnabledCaret} />}
      </EditorButton>
    </EditorPopover>
  );
};
