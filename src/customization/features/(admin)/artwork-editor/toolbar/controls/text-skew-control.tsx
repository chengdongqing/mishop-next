import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { Form, Slider, Space, Switch } from "antd";
import { TextSkewIcon } from "@/components/icons/customization/editor-toolbar";
import { toolbarClasses } from "../toolbar-classes";

const TextSkewControl = function TextSkewControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("skewEnable", "skewX", "skewY");
  const edit = useLayerEdit();

  return (
    <EditorPopover
      content={
        <Form layout={"vertical"} style={{ width: "240px" }}>
          <Space style={{ marginBottom: "10px" }}>
            <Switch
              checked={!!tools.skewEnable}
              aria-label={editorT("启用倾斜")}
              onChange={(value) => {
                edit(({ tools }) => {
                  tools.skewEnable = value;
                  tools.skewX = tools.skewY = 0;
                });
              }}
            />{" "}
            {editorT("启用倾斜")}
          </Space>
          {tools.skewEnable && (
            <>
              <Form.Item label={editorT("水平倾斜:")}>
                <Slider
                  min={-60}
                  max={60}
                  ariaLabelForHandle={editorT("水平倾斜")}
                  value={tools.skewX || 0}
                  onChange={(value) => {
                    edit((draft) => {
                      draft.tools.skewX = value;
                    });
                  }}
                />
              </Form.Item>
              <Form.Item label={editorT("垂直倾斜:")} extra={editorT("(倾斜无法与曲线同时生效)")}>
                <Slider
                  min={-60}
                  max={60}
                  ariaLabelForHandle={editorT("垂直倾斜")}
                  value={tools.skewY || 0}
                  onChange={(value) => {
                    edit((draft) => {
                      draft.tools.skewY = value;
                    });
                  }}
                />
              </Form.Item>
            </>
          )}
        </Form>
      }
    >
      <EditorButton title={editorT("文本倾斜")}>
        <TextSkewIcon />
        {tools.skewEnable && <div className={toolbarClasses.textEnabledCaret} />}
      </EditorButton>
    </EditorPopover>
  );
};

export default TextSkewControl;
