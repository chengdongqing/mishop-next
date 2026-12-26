import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton, EditorPopover } from "@pod/components";
import { adjustClipartReposition } from "@pod/hooks/artwork/useReposition";
import {
  useEditor,
  useEditorApi,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useShallow } from "zustand/react/shallow";
import { IArtworkLayer } from "@pod/types/artwork";
import { formatNumber } from "@pod/utils/format";
import { Checkbox, Divider, Form, InputNumber, Space } from "antd";

const TransformControl = function TransformControl({
  layerType,
}: {
  layerType: IArtworkLayer["type"];
}) {
  const editorT = useEditorT();

  const tools = useEditor(
    useShallow((state) => {
      const tools = selectCurrentLayer(state)?.tools;
      return {
        top: tools?.top ?? 0,
        left: tools?.left ?? 0,
        angle: tools?.angle ?? 0,
        width: layerType === "color" ? (tools?.width ?? 0) : 0,
        height: layerType === "color" ? (tools?.height ?? 0) : 0,
        flipX: layerType === "image" ? tools?.flipX : undefined,
        flipY: layerType === "image" ? tools?.flipY : undefined,
      };
    }),
  );
  const edit = useLayerEdit();
  const api = useEditorApi();

  return (
    <EditorPopover
      destroyOnHidden
      content={
        <>
          <Form labelAlign={"left"} labelCol={{ span: 8 }} className={chrome.positionPanel}>
            {layerType === "color" && (
              <>
                <Form.Item label={editorT("宽度")}>
                  <Space>
                    <InputNumber
                      aria-label={editorT("宽度")}
                      min={0}
                      value={formatNumber(tools.width)}
                      onChange={(value) => {
                        edit((draft) => {
                          draft.tools.width = value || 0;
                        });
                      }}
                    />
                    px
                  </Space>
                </Form.Item>
                <Form.Item label={editorT("高度")}>
                  <Space>
                    <InputNumber
                      aria-label={editorT("高度")}
                      min={0}
                      value={formatNumber(tools.height)}
                      onChange={(value) => {
                        edit((draft) => {
                          draft.tools.height = value || 0;
                        });
                      }}
                    />
                    px
                  </Space>
                </Form.Item>
              </>
            )}
            <Form.Item label={editorT("上边")}>
              <Space>
                <InputNumber
                  aria-label={editorT("上边")}
                  value={formatNumber(tools.top)}
                  onChange={(value) => {
                    edit((draft) => {
                      draft.tools.top = value || 0;
                    });
                  }}
                />
                px
              </Space>
            </Form.Item>
            <Form.Item label={editorT("左边")}>
              <Space>
                <InputNumber
                  aria-label={editorT("左边")}
                  value={formatNumber(tools.left)}
                  onChange={(value) => {
                    edit((draft) => {
                      draft.tools.left = value || 0;
                    });
                  }}
                />
                px
              </Space>
            </Form.Item>
            <Form.Item label={editorT("角度")}>
              <Space>
                <InputNumber
                  aria-label={editorT("角度")}
                  min={-180}
                  max={180}
                  value={formatNumber(tools.angle)}
                  onChange={(value) => {
                    edit((draft) => {
                      adjustClipartReposition(
                        draft.tools,
                        api.getState().rect,
                        (value || 0) - draft.tools.angle,
                      );
                      draft.tools.angle = value || 0;
                    });
                  }}
                />
                deg
              </Space>
            </Form.Item>
          </Form>
          {layerType === "image" && (
            <>
              <Divider />
              <Space>
                <Checkbox
                  checked={tools.flipX}
                  onClick={() => {
                    edit((draft) => {
                      draft.tools.flipX = !draft.tools.flipX;
                    });
                  }}
                >
                  {editorT("水平翻转")}
                </Checkbox>
                <Checkbox
                  checked={tools.flipY}
                  onClick={() => {
                    edit((draft) => {
                      draft.tools.flipY = !draft.tools.flipY;
                    });
                  }}
                >
                  {editorT("垂直翻转")}
                </Checkbox>
              </Space>
            </>
          )}
        </>
      }
    >
      <EditorButton>{editorT("图层位置")}</EditorButton>
    </EditorPopover>
  );
};

export default TransformControl;
