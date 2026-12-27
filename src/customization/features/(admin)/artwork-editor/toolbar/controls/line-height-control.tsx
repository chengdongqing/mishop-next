import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { LineHeightOutlined } from "@ant-design/icons";
import { Form, Slider } from "antd";

const LineHeightControl = function LineHeightControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("lineHeight");
  const edit = useLayerEdit();
  function handleLineHeightChange(value: number) {
    edit((draft) => {
      draft.tools.lineHeight = value;
      recomputeTextLayout(draft);
    });
  }

  return (
    <EditorPopover
      content={
        <Form layout={"vertical"} style={{ width: "240px" }}>
          <Form.Item label={editorT("行高:")}>
            <Slider
              min={1}
              max={2}
              step={0.1}
              ariaLabelForHandle={editorT("行高")}
              value={tools.lineHeight || 1.5}
              onChange={handleLineHeightChange}
            />
          </Form.Item>
        </Form>
      }
    >
      <EditorButton title={editorT("行高")}>
        <LineHeightOutlined style={{ fontSize: "18px" }} />
      </EditorButton>
    </EditorPopover>
  );
};

export default LineHeightControl;
