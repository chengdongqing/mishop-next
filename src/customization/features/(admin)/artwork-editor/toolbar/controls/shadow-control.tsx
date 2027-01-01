import {
  localShadowLighting,
  setShadowFollowLight,
  shadowDistance,
} from "@pod/utils/artwork/shadow";
import type { Lighting } from "@pod/utils/artwork/material";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LightFields } from "../../lighting-fields";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { ColorPicker, Form, InputNumber, Space, Switch } from "antd";
import { ShadowIcon } from "@/components/icons/customization/editor-toolbar";

export default function ShadowControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields(
    "shadowEnabled",
    "shadowFollowLight",
    "shadowDistance",
    "shadowLighting",
    "shadowColor",
    "shadowBlur",
  );
  const edit = useLayerEdit();
  const globalLight = useEditor((state) => state.artwork?.plan_config?.materialLight);
  const local = localShadowLighting(tools);
  const distance = tools.shadowFollowLight ? shadowDistance(tools) : local.distance;

  function changeLight(next: Lighting) {
    edit((draft) => {
      const baseline = localShadowLighting(draft.tools);
      draft.tools.shadowLighting = { ...next, distance: baseline.distance };
    });
  }

  function changeDistance(next: number | null) {
    edit((draft) => {
      if (draft.tools.shadowFollowLight) draft.tools.shadowDistance = next ?? 0;
      else
        draft.tools.shadowLighting = {
          ...localShadowLighting(draft.tools),
          distance: next ?? 0,
        };
    });
  }

  function handleSwitch(open: boolean) {
    edit(({ tools }) => {
      if (open && tools.shadowFollowLight === undefined) tools.shadowFollowLight = true;
      tools.shadowEnabled = open;
      if (open) {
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
          <Form layout={"vertical"} size={"large"} style={{ width: "min(440px, 85vw)" }}>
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
                      edit((draft) => setShadowFollowLight(draft.tools, follow, globalLight))
                    }
                  />
                  {editorT("跟随全局光照")}
                </div>
                <div className="flex flex-wrap items-start gap-4">
                  <Form.Item label={editorT("阴影颜色:")}>{panel}</Form.Item>
                  <div className="min-w-[155px] flex-1">
                    {!tools.shadowFollowLight && <LightFields light={local} change={changeLight} />}
                    <Form.Item label={editorT("阴影距离")}>
                      <InputNumber
                        style={{ width: "100%" }}
                        min={0}
                        max={tools.shadowFollowLight ? 999 : Math.max(999, Math.ceil(distance))}
                        aria-label={editorT("阴影距离")}
                        value={distance}
                        onChange={changeDistance}
                      />
                    </Form.Item>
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
                </div>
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
