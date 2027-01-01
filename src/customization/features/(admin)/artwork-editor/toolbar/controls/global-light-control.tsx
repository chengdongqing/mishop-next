import { BulbOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useEditorT } from "@/i18n/admin/editor-client";
import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { EditorPopover } from "@pod/components/EditorPopover/EditorPopover";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { lighting, type Lighting } from "@pod/utils/artwork/material";
import { LightFields } from "../../lighting-fields";

const panelStyle = {
  width: "min(300px, 80vw)",
  maxHeight: "70vh",
  overflowY: "auto" as const,
  padding: 4,
};
export function GlobalLightControl() {
  const t = useEditorT();
  const light = lighting(useEditor((s) => s.artwork?.plan_config?.materialLight));
  const { editDocument } = useEditorActions();
  function change(next: Lighting) {
    editDocument((draft) => {
      draft.plan_config ??= { type: 1, title: "", placeholder: "" };
      draft.plan_config.materialLight = next;
    });
  }
  return (
    <div className="flex items-center gap-1">
      <EditorPopover
        content={
          <div style={panelStyle}>
            <strong>{t("全局光照")}</strong>
            <LightFields light={light} change={change} />
            <Button size="small" onClick={() => change(lighting())}>
              {t("恢复默认")}
            </Button>
          </div>
        }
      >
        <EditorButton title={t("全局光照")}>
          <BulbOutlined />
        </EditorButton>
      </EditorPopover>
    </div>
  );
}
