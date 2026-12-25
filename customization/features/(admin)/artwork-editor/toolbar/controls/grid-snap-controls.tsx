import { useEditorT } from "@/i18n/admin/editor-client";
import { EditorButton, EditorPopover } from "@pod/components";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { TableOutlined } from "@ant-design/icons";
import { Space, Switch } from "antd";
import { memo } from "react";

const GridSnapControls = memo(function GridSnapControls() {
  const editorT = useEditorT();

  const showGrid = useEditor((state) => state.settings.showGrid);
  const smartGuides = useEditor((state) => state.settings.smartGuides);
  const { updateSettings } = useEditorActions();

  return (
    <EditorPopover
      content={
        <Space direction={"vertical"} style={{ fontSize: "12px" }}>
          <Space size={4}>
            <Switch
              size={"small"}
              aria-label={editorT("显示网格")}
              checked={showGrid}
              onChange={(value) => {
                updateSettings({
                  showGrid: value,
                });
              }}
            />
            <div style={{ paddingTop: "4px" }}>{editorT("显示网格")}</div>
          </Space>
          <Space size={4}>
            <Switch
              size="small"
              aria-label={editorT("智能辅助线")}
              checked={smartGuides !== false}
              onChange={(value) => updateSettings({ smartGuides: value })}
            />
            <div style={{ paddingTop: "4px" }}>{editorT("智能辅助线")}</div>
          </Space>
          {/*<Space size={4}>
            <Switch
              size={'small'}
              checked={settings.gridSnapping}
              onChange={(value) => {
                updateSettings({
                  gridSnapping: value
                })
              }}
            />
            <div style={{ paddingTop: '4px' }}>网格吸附</div>
          </Space>*/}
        </Space>
      }
    >
      <EditorButton title={editorT("网格与辅助线")} small>
        <TableOutlined />
      </EditorButton>
    </EditorPopover>
  );
});

export default GridSnapControls;
