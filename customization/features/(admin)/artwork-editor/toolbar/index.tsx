import { useEditorT } from "@/i18n/admin/editor-client";
import { VerticalDividingLine } from "@pod/components";
import { ZoomControl } from "@pod/components/Controls";
import {
  selectArtworkSize,
  selectCurrentLayer,
  useEditor,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useShallow } from "zustand/react/shallow";
import type { IArtworkLayer } from "@pod/types/artwork";
import { Fragment, memo } from "react";
import { Space } from "antd";
import AlignControl from "./controls/align-control";
import BgColorControl from "./controls/bg-color-control";
import CalendarControls from "./controls/calendar-controls";
import GridSnapControls from "./controls/grid-snap-controls";
import ShadowControl from "./controls/shadow-control";
import TextControls from "./controls/text-controls";
import TransformControl from "./controls/transform-control";
import UndoRedoControls from "./controls/undo-redo-controls";
import styles from "./styles.module.css";

// The toolbar layout only depends on selection identity/type and interaction
// mode, never the selected layer object or its changing geometry.
const ToolBar = memo(function ToolBar() {
  const editorT = useEditorT();

  const { layerId, layerType, templateId, reposition, hasGroup } = useEditor(
    useShallow((state) => ({
      layerId: state.currentLayerId,
      layerType: selectCurrentLayer(state)?.type,
      templateId: state.currentTemplateId,
      reposition: !!state.reposition,
      hasGroup: state.temporaryLayerGroup.length > 0,
    })),
  );
  return (
    <Space
      size={0}
      split={<VerticalDividingLine />}
      className={styles.ToolBar}
      role="group"
      aria-label={editorT("设计工具栏")}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {!reposition && <UndoRedoControls />}
      <ToolbarZoomControl />
      <GridSnapControls />
      {renderControls(layerType, reposition, hasGroup, `${templateId}:${layerId}`)}
    </Space>
  );
});
export default ToolBar;

const ToolbarZoomControl = memo(function ToolbarZoomControl() {
  const artworkSize = useEditor(useShallow(selectArtworkSize));
  const zoom = useEditor((state) => state.zoom);
  const containerSize = useEditor((state) => state.containerSize);
  const { setZoom } = useEditorActions();
  return (
    <ZoomControl
      zoom={zoom}
      artworkSize={artworkSize}
      containerSize={containerSize}
      onChange={setZoom}
    />
  );
});

function renderControls(
  layerType: IArtworkLayer["type"] | undefined,
  reposition: boolean,
  hasGroup: boolean,
  key: string,
) {
  if (!layerType) {
    // 多选模式下可以对齐
    if (hasGroup) {
      return <AlignControl key={key} />;
    }
    return null;
  }

  switch (layerType) {
    case "image":
      return (
        !reposition && (
          <Fragment key={key}>
            <TransformControl layerType={layerType} />
            <AlignControl />
            <ShadowControl />
          </Fragment>
        )
      );
    case "text":
    case "paragraph":
      return (
        <Fragment key={key}>
          <TransformControl layerType={layerType} />
          <AlignControl />
          <TextControls layerType={layerType} />
        </Fragment>
      );
    case "color":
      return (
        <Fragment key={key}>
          <TransformControl layerType={layerType} />
          <AlignControl />
          <BgColorControl />
        </Fragment>
      );
    case "calendar":
      return (
        <Fragment key={key}>
          <TransformControl layerType={layerType} />
          <AlignControl />
          <CalendarControls />
        </Fragment>
      );
    case "neon":
      return (
        <Fragment key={key}>
          <TransformControl layerType={layerType} />
          <AlignControl />
          <TextControls layerType={layerType} />
        </Fragment>
      );
    case "group":
      return <AlignControl key={key} />;
  }
}
