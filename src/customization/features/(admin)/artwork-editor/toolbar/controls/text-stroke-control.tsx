import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton } from "@pod/components";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useToolbarFields } from "./toolbar-fields";
import { ColorPicker, Form, InputNumber, Space, Switch } from "antd";
import { TextStrokeIcon } from "@/components/icons/customization/editor-toolbar";
import { toolbarClasses } from "../toolbar-classes";

const TextStrokeControl = function TextStrokeControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("stroke", "strokeWidth", "strokeEnable");
  const layerType = useEditor((state) => selectCurrentLayer(state)?.type);
  const edit = useLayerEdit();

  return (
    <ColorPicker
      value={tools.stroke}
      onChangeComplete={(color) => {
        edit((draft) => {
          draft.tools.stroke = color.toHexString();
        });
      }}
      panelRender={(panel) => {
        return (
          <Form layout={"vertical"} size={"large"} style={{ width: "234px" }}>
            <Space style={{ marginBottom: "10px" }}>
              <Switch
                aria-label={editorT("启用描边")}
                checked={tools.strokeEnable}
                onChange={(value) => {
                  edit(({ tools }) => {
                    tools.strokeEnable = value;
                    if (value) {
                      if (!tools.strokeWidth || tools.strokeWidth <= 0) tools.strokeWidth = 1;
                      if (!tools.stroke) tools.stroke = "#ff0000";
                    }
                  });
                }}
              />{" "}
              {editorT("启用描边")}
            </Space>
            {tools.strokeEnable && (
              <>
                <Form.Item label={editorT("描边宽度:")}>
                  <InputNumber
                    style={{ width: "100%" }}
                    placeholder={editorT("请输入")}
                    max={999}
                    min={0}
                    suffix="px"
                    aria-label={editorT("描边宽度")}
                    value={tools.strokeWidth}
                    onChange={(value) => {
                      edit((draft) => {
                        draft.tools.strokeWidth = value || 0;
                      });
                    }}
                  />
                </Form.Item>
                {layerType !== "neon" && (
                  <Form.Item label={editorT("描边颜色:")}>{panel}</Form.Item>
                )}
              </>
            )}
          </Form>
        );
      }}
    >
      <EditorButton title={editorT("文本描边")}>
        <TextStrokeIcon />
        {tools.strokeEnable && <div className={toolbarClasses.textEnabledCaret} />}
      </EditorButton>
    </ColorPicker>
  );
};

export default TextStrokeControl;
