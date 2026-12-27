import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { Form, InputNumber, Row, Slider, Space, Switch } from "antd";
import { TextCurveIcon } from "@/components/icons/customization/editor-toolbar";
import { toolbarClasses } from "../toolbar-classes";

const TextCurveControl = function TextCurveControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("curveEnable", "curveRadius");
  const edit = useLayerEdit();

  /**
   * 处理值变化
   */
  function handleValueChange(value: number | null) {
    edit((draft) => {
      draft.tools.curveRadius = value || 0;
    });
  }

  return (
    <EditorPopover
      content={
        <Form layout={"vertical"} style={{ width: "320px" }}>
          <Space style={{ marginBottom: "10px" }}>
            <Switch
              checked={!!tools.curveEnable}
              aria-label={editorT("启用曲线")}
              onChange={(value) => {
                edit(({ tools }) => {
                  tools.curveEnable = value;
                  tools.curveRadius = 50;
                });
              }}
            />{" "}
            {editorT("启用曲线")}
          </Space>
          {tools.curveEnable && (
            <Form.Item
              label={editorT("曲线半径:")}
              extra={editorT("(曲线无法与倾斜、文本背景同时生效)")}
            >
              <Row align={"middle"}>
                <Slider
                  min={-200}
                  max={200}
                  style={{ flex: 3, marginRight: "30px" }}
                  ariaLabelForHandle={editorT("曲线半径")}
                  value={tools.curveRadius || 0}
                  onChange={handleValueChange}
                />
                <InputNumber
                  min={-200}
                  max={200}
                  size={"large"}
                  style={{ flex: 1 }}
                  aria-label={editorT("曲线半径")}
                  value={tools.curveRadius || 0}
                  onChange={handleValueChange}
                />
              </Row>
            </Form.Item>
          )}
        </Form>
      }
    >
      <EditorButton title={editorT("文本曲线")}>
        <TextCurveIcon />
        {tools.curveEnable && <div className={toolbarClasses.textEnabledCaret} />}
      </EditorButton>
    </EditorPopover>
  );
};

export default TextCurveControl;
