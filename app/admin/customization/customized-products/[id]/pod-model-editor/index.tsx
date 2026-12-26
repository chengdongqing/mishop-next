"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { DropdownButton, FullScreenModal } from "@pod/components";
import { EditorHeader } from "@pod/components/EditorWorkspace/EditorHeader";
import chrome from "@pod/components/EditorWorkspace/EditorChrome.module.css";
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
import styles from "./styles.module.css";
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
    <FullScreenModal
      open={open}
      onClose={onCancel}
      className={styles.MockupEditor}
      role="dialog"
      aria-modal={true}
      aria-label={t("binding.mockupEditor")}
    >
      <MockupEditorContext
        backgroundColor={backgroundColor}
        layers={layers}
        sourceArtworks={artworks}
      >
        <MockupComputedContext>
          <Header onCancel={onCancel} onOk={onOk} />
          <Row wrap={false} className={styles.EditorBody}>
            <LeftSide />
            <EditorMain />
          </Row>
        </MockupComputedContext>
      </MockupEditorContext>
    </FullScreenModal>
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
    <EditorHeader>
      <div className={chrome.heading}>{t("binding.mockupEditor")}</div>
      <Space>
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
    <main className={styles.EditorMain} ref={containerRef}>
      <MockupCanvasContext productImageSize={imageSize} containerSize={containerSize}>
        <ToolBar />
        <MockupCanvas />
      </MockupCanvasContext>
    </main>
  );
}
