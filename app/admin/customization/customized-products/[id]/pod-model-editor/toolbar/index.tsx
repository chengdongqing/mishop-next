"use no memo";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useAdminT } from "@/i18n/admin/client";
import { GridGuideControls } from "@pod/components/EditorWorkspace/GridGuideControls";
import { EditorButton, EditorPopover } from "@pod/components";
import { EditorUndoRedoControls } from "@pod/components/EditorWorkspace/EditorUndoRedoControls";
import { EditorToolbar } from "@pod/components/EditorWorkspace/EditorToolbar";
import { ZoomControl } from "@pod/components/Controls";
import { useMockupCanvasContext } from "@pod/contexts/campaign/MockupCanvasContext";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { formatNumber } from "@pod/utils/format";
import { BgColorsOutlined } from "@ant-design/icons";
import { ColorPicker, Form, InputNumber, Space, Switch } from "antd";
import { memo, useState } from "react";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";

const ToolBar = memo(function MockupToolbar() {
  const { value: context, history, canUndo, canRedo } = useMockupEditorContext();
  const { currentLayer } = useMockupComputedContext();
  const { productImageSize, containerSize } = useMockupCanvasContext();

  return (
    <EditorToolbar>
      <EditorUndoRedoControls
        canUndo={canUndo}
        canRedo={canRedo}
        undo={history.undo}
        redo={history.redo}
      />
      <ZoomControl
        zoom={context.zoom}
        artworkSize={productImageSize}
        containerSize={containerSize}
        onChange={(value) => {
          context.zoom = value;
        }}
      />
      <GridSnapControls />
      {currentLayer && <TransformControl />}
      <BgColorControl />
      <PreviewControl />
    </EditorToolbar>
  );
});

function PreviewControl() {
  const t = useAdminT();
  const context = useMockupEditorContext().value;

  return (
    <Space>
      <Switch
        size="small"
        aria-label={t("binding.previewDesign")}
        checked={context.previewArtwork}
        onChange={(value) => {
          context.previewArtwork = value;
        }}
      />
      {t("binding.previewDesign")}
    </Space>
  );
}

function GridSnapControls() {
  const t = useEditorT();
  const context = useMockupEditorContext().value;
  return (
    <GridGuideControls
      showGrid={context.showGrid}
      smartGuides={context.smartGuides}
      onGridChange={(value) => (context.showGrid = value)}
      onGuidesChange={(value) => (context.smartGuides = value)}
      labels={{ grid: t("显示网格"), guides: t("智能辅助线"), title: t("网格与辅助线") }}
    />
  );
}

function TransformControl() {
  const t = useAdminT();
  const { currentLayer } = useMockupComputedContext();
  const { history } = useMockupEditorContext();
  if (!currentLayer) return null;
  const rect = currentLayer.rect;

  return (
    <EditorPopover
      destroyOnHidden
      content={
        currentLayer && (
          <Form labelCol={{ span: 8 }} labelAlign={"left"} className={chrome.positionPanel}>
            <Form.Item label={t("binding.top")}>
              <Space>
                <Form.Item noStyle>
                  <InputNumber
                    aria-label={t("binding.top")}
                    value={formatNumber(rect.top)}
                    onChange={(value) => {
                      history.edit(() => {
                        rect.top = value || 0;
                      });
                    }}
                  />
                </Form.Item>
                px
              </Space>
            </Form.Item>
            <Form.Item label={t("binding.left")}>
              <Space>
                <Form.Item noStyle>
                  <InputNumber
                    aria-label={t("binding.left")}
                    value={formatNumber(rect.left)}
                    onChange={(value) => {
                      history.edit(() => {
                        rect.left = value || 0;
                      });
                    }}
                  />
                </Form.Item>
                px
              </Space>
            </Form.Item>
            <Form.Item label={t("binding.angle")}>
              <Space>
                <Form.Item noStyle>
                  <InputNumber
                    min={-180}
                    max={180}
                    aria-label={t("binding.angle")}
                    value={formatNumber(rect.angle)}
                    onChange={(value) => {
                      history.edit(() => {
                        rect.angle = value || 0;
                      });
                    }}
                  />
                </Form.Item>
                deg
              </Space>
            </Form.Item>
          </Form>
        )
      }
    >
      <EditorButton>{t("binding.position")}</EditorButton>
    </EditorPopover>
  );
}

function BgColorControl() {
  const t = useAdminT();
  const { value: context, history } = useMockupEditorContext();

  const [open, setOpen] = useState(false);

  return (
    <ColorPicker
      trigger="click"
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) history.endGesture();
      }}
      allowClear
      value={context.backgroundColor}
      onChange={(color) => {
        history.beginGesture();
        context.backgroundColor = color.cleared ? undefined : color.toHexString();
      }}
      onChangeComplete={history.endGesture}
    >
      <span style={{ display: "inline-flex" }}>
        <EditorButton
          title={t("binding.backgroundColor")}
          aria-label={t("binding.backgroundColor")}
          aria-expanded={open}
        >
          <BgColorsOutlined style={{ color: context.backgroundColor }} />
        </EditorButton>
      </span>
    </ColorPicker>
  );
}

export default ToolBar;
