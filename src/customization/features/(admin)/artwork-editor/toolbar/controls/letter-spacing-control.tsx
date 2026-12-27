import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { Form, InputNumber, Row, Slider } from "antd";
import { LetterSpacingIcon } from "@/components/icons/customization/editor-toolbar";

const LetterSpacingControl = function LetterSpacingControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("letterSpacing");
  const edit = useLayerEdit();

  /**
   * 处理值变化
   */
  function handleValueChange(value: number | null) {
    edit((draft) => {
      draft.tools.letterSpacing = value || 0;
      recomputeTextLayout(draft);
    });
  }

  return (
    <EditorPopover
      content={
        <Form layout={"vertical"} style={{ width: "320px" }}>
          <Form.Item label={editorT("文字间距:")}>
            <Row align={"middle"}>
              <Slider
                min={-200}
                max={800}
                style={{ flex: 3, marginRight: "30px" }}
                ariaLabelForHandle={editorT("文字间距")}
                value={tools.letterSpacing || 0}
                onChange={handleValueChange}
              />
              <InputNumber
                min={-200}
                max={800}
                size={"large"}
                style={{ flex: 1 }}
                aria-label={editorT("文字间距")}
                value={tools.letterSpacing || 0}
                onChange={handleValueChange}
              />
            </Row>
          </Form.Item>
        </Form>
      }
    >
      <EditorButton title={editorT("文字间距")}>
        <LetterSpacingIcon />
      </EditorButton>
    </EditorPopover>
  );
};

export default LetterSpacingControl;
