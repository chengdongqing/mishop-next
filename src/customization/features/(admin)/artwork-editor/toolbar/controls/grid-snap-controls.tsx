import { useEditorT } from "@/i18n/admin/editor-client";
import { GridGuideControls } from "@pod/components/EditorWorkspace/GridGuideControls";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { memo } from "react";
const GridSnapControls = memo(function GridSnapControls() {
  const t = useEditorT();
  const showGrid = useEditor((s) => s.settings.showGrid);
  const smartGuides = useEditor((s) => s.settings.smartGuides);
  const { updateSettings } = useEditorActions();
  return (
    <GridGuideControls
      showGrid={showGrid}
      smartGuides={smartGuides !== false}
      onGridChange={(value) => updateSettings({ showGrid: value })}
      onGuidesChange={(value) => updateSettings({ smartGuides: value })}
      labels={{ grid: t("显示网格"), guides: t("智能辅助线"), title: t("网格与辅助线") }}
    />
  );
});
export default GridSnapControls;
