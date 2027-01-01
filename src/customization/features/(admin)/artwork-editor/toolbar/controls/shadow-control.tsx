import { shadowDistance } from "@pod/utils/artwork/shadow";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton } from "@pod/components";
import { ColorPicker, Form, InputNumber, Space, Switch } from "antd";
import { ShadowIcon } from "@/components/icons/customization/editor-toolbar";

export default function ShadowControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields(
    "shadowEnabled",
    "shadowFollowLight",
    "shadowDistance",
    "shadowColor",
    "shadowX",
    "shadowY",
    "shadowBlur",
  );
  const edit = useLayerEdit();

  function handleSwitch(open: boolean) {
    edit(({ tools }) => {
      if (
        open &&
        tools.shadowEnabled === undefined &&
        tools.shadowX === undefined &&
        tools.shadowY === undefined
      )
        tools.shadowFollowLight = true;
      tools.shadowEnabled = open;
      if (open) {
        tools.shadowX ??= 0;
        tools.shadowY ??= 0;
        tools.shadowBlur ??= 10;
        tools.shadowColor ??= "#000000";
      }
    });
  }

  return (
    <ColorPicker
      value={tools.shadowColor}
      onChangeComplete={(color) => {
        edit((draft) => {
          draft.tools.shadowColor = color.toHexString();
        });
      }}
      panelRender={(panel) => {
        return (
          <Form layout={"vertical"} size={"large"} style={{ width: "360px" }}>
            <Space style={{ marginBottom: "10px" }}>
              <Switch
                aria-label={editorT("启用阴影")}
                checked={tools.shadowEnabled}
                onChange={handleSwitch}
              />
              {editorT("启用阴影")}
            </Space>
            {tools.shadowEnabled && (
              <>
                <div className="mb-3 flex items-center gap-2">
                  <Switch
                    checked={!!tools.shadowFollowLight}
                    aria-label={editorT("跟随全局光照")}
                    onChange={(follow) =>
                      edit((draft) => {
                        draft.tools.shadowFollowLight = follow;
                      })
                    }
                  />
                  {editorT("跟随全局光照")}
                </div>
                <Space size={18}>
                  <Form.Item label={editorT("阴影颜色:")}>{panel}</Form.Item>
                  <div>
                    {tools.shadowFollowLight ? (
                      <Form.Item label={editorT("阴影距离")}>
                        <InputNumber
                          style={{ width: "100%" }}
                          min={0}
                          max={999}
                          aria-label={editorT("阴影距离")}
                          value={shadowDistance(tools)}
                          onChange={(distance) =>
                            edit((draft) => {
                              draft.tools.shadowDistance = distance ?? 0;
                            })
                          }
                        />
                      </Form.Item>
                    ) : (
                      <>
                        <Form.Item label={editorT("水平偏移:")}>
                          <InputNumber
                            style={{ width: "100%" }}
                            max={999}
                            min={-999}
                            aria-label={editorT("水平偏移")}
                            value={tools.shadowX ?? 0}
                            onChange={(value) => {
                              edit((draft) => {
                                draft.tools.shadowX = value || 0;
                              });
                            }}
                          />
                        </Form.Item>
                        <Form.Item label={editorT("垂直偏移:")}>
                          <InputNumber
                            style={{ width: "100%" }}
                            max={999}
                            min={-999}
                            aria-label={editorT("垂直偏移")}
                            value={tools.shadowY ?? 0}
                            onChange={(value) => {
                              edit((draft) => {
                                draft.tools.shadowY = value || 0;
                              });
                            }}
                          />
                        </Form.Item>
                      </>
                    )}
                    <Form.Item label={editorT("模糊范围:")}>
                      <InputNumber
                        style={{ width: "100%" }}
                        max={999}
                        min={1}
                        aria-label={editorT("模糊范围")}
                        value={tools.shadowBlur ?? 0}
                        onChange={(value) => {
                          edit((draft) => {
                            draft.tools.shadowBlur = value || 0;
                          });
                        }}
                      />
                    </Form.Item>
                  </div>
                </Space>
              </>
            )}
          </Form>
        );
      }}
    >
      <EditorButton title={editorT("阴影")}>
        <ShadowIcon />
      </EditorButton>
    </ColorPicker>
  );
}
