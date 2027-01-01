"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { DropdownButton } from "@pod/components";
import { EditorDialog } from "@pod/components/EditorWorkspace/EditorDialog";
import { EditorHeader } from "@pod/components/EditorWorkspace/EditorHeader";
import {
  EditorEngineProvider,
  EngineControl,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useCampaignComputedContext } from "./campaign-source";
import { MockupCanvasContext } from "@pod/contexts/campaign/MockupCanvasContext";
import { MockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import {
  MockupEditorContext,
  useMockupEditorContext,
} from "@pod/contexts/campaign/MockupEditorContext";
import { ICampaignLayer } from "@pod/types/campaign";
import { useSize } from "ahooks";
import { Button, Row, Space } from "antd";
import { useRef, useEffect } from "react";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import LeftSide from "./left-side";
import MockupCanvas from "./mockup-canvas";
import { ModelArtworkSources } from "./model-artwork-sources";
import ToolBar from "./toolbar";

interface MockupEditorProps {
  open?: boolean;
  backgroundColor?: string;
  layers?: ICampaignLayer[];
  onCancel: () => void;
  onOk: (values: { backgroundColor?: string; layers: ICampaignLayer[] }) => void;
}

export default function MockupEditor({
  open,
  backgroundColor,
  layers,
  onCancel,
  onOk,
}: MockupEditorProps) {
  const t = useAdminT();
  const { artworks } = useCampaignComputedContext();
  useEffect(() => {
    const clear = () => {
      const store = useCachedLayerStore.getState();
      store.setCachedRect(null);
      store.setCachedMask(null);
      store.setCachedPerspective(null);
      store.setGuides([]);
    };
    clear();
    return clear;
  }, []);
  return (
    <EditorDialog
      open={open}
      contentProps={{ "data-editor-shell": "" }}
      onClose={onCancel}
      className="bg-[var(--editor-workspace)] text-[color:var(--editor-text)]"
      title={t("binding.mockupEditor")}
    >
      <EditorEngineProvider>
        <MockupEditorContext
          backgroundColor={backgroundColor}
          layers={layers}
          sourceArtworks={artworks}
        >
          <MockupComputedContext>
            <ModelArtworkSources />
            <Header onCancel={onCancel} onOk={onOk} />
            <Row
              data-editor-workspace
              data-model-editor-workspace
              wrap={false}
              className="h-[calc(100vh_-_45px)] overflow-hidden select-none"
            >
              <LeftSide />
              <EditorMain />
            </Row>
          </MockupComputedContext>
        </MockupEditorContext>
      </EditorEngineProvider>
    </EditorDialog>
  );
}

function Header({
  onCancel,
  onOk,
}: {
  onCancel: () => void;
  onOk: (values: { backgroundColor?: string; layers: ICampaignLayer[] }) => void;
}) {
  const t = useAdminT();
  const { backgroundColor, layers } = useMockupEditorContext().value;

  function handleConfirm() {
    onOk({ backgroundColor, layers });
  }

  return (
    <EditorHeader className="grid! grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-2">
      <div className={chrome.heading + " min-w-0 justify-self-start"}>
        {t("binding.mockupEditor")}
      </div>
      <div className="justify-self-center">
        <EngineControl gpuComparison htmlControlComparison />
      </div>
      <Space className="min-w-0 justify-self-end">
        <Button type={"text"} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <DropdownButton text={t("common.save")} onClick={handleConfirm} />
      </Space>
    </EditorHeader>
  );
}

function EditorMain() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useSize(containerRef);
  const { imageSize } = useCampaignComputedContext();

  return (
    <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col" ref={containerRef}>
      <MockupCanvasContext productImageSize={imageSize} containerSize={containerSize}>
        <ToolBar />
        <MockupCanvas />
      </MockupCanvasContext>
    </main>
  );
}
