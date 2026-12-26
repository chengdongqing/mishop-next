import { useEditorT } from "@/i18n/admin/editor-client";
import { LazyContainer } from "@pod/components";
import {
  ArtworkEditorContext,
  useEditor,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IBasicArtwork } from "@pod/types/artwork";
import { useArtwork } from "@pod/hooks/artwork";
import { Col, Row } from "antd";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useEffect, useRef, type ReactNode } from "react";
import { useSize } from "ahooks";
import { useNavigate, useParams } from "@pod/routing/navigation";
import ArtworkCanvas from "./artwork-canvas";
import ArtworkForm from "./artwork-form";
import Header from "./header";
import LeftSide from "./left-side";
import RightSide from "./right-side";
import ToolBar from "./toolbar";

export default function ArtworkEditorPage({
  children,
  onSaved,
}: {
  children?: ReactNode;
  onSaved?: (artwork: IBasicArtwork) => void;
}) {
  const editorT = useEditorT();

  const { artworkId, layerId } = useParams();
  const [artwork, loading] = useArtwork(artworkId);
  const navigate = useNavigate();

  return (
    <div className="pod-artwork-editor">
      <a className="skip-link" href="#artwork-canvas-main">
        {editorT("跳到设计画布")}
      </a>
      <h1 className="sr-only">{editorT("设计编辑器")}</h1>
      {artworkId && loading && (!artwork || Number(artwork.id) !== Number(artworkId)) ? (
        <AdminSkeleton variant="editor" />
      ) : (
        <ArtworkEditorContext artwork={artwork} layerId={layerId}>
          <EditorLayout onSaved={onSaved}>{children}</EditorLayout>
        </ArtworkEditorContext>
      )}

      {/* 新建设计时弹出 */}
      <LazyContainer open={!artworkId}>
        <ArtworkForm
          onCancel={() => {
            navigate("/artworks", {
              replace: true,
            });
          }}
          onOk={(artwork) => {
            navigate(`/artworks/${artwork.id}`, {
              replace: true,
            });
          }}
        />
      </LazyContainer>
    </div>
  );
}

function EditorLayout({
  children,
  onSaved,
}: {
  children?: ReactNode;
  onSaved?: (artwork: IBasicArtwork) => void;
}) {
  const showPreview = useEditor((state) => state.settings.showPreview);
  return (
    <>
      <Header onSaved={onSaved} />
      <Row
        wrap={false}
        className={
          "h-[calc(100vh-45px)] w-screen overflow-hidden bg-[var(--editor-workspace)] text-[var(--editor-text)] select-none"
        }
      >
        <Col span={6}>
          <LeftSide>{children}</LeftSide>
        </Col>
        <Col span={showPreview ? 12 : 18}>
          <ArtworkEditorMain />
        </Col>
        <Col flex={1}>
          <RightSide />
        </Col>
      </Row>
    </>
  );
}

function ArtworkEditorMain() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useSize(containerRef);
  const { setContainerSize } = useEditorActions();
  useEffect(() => setContainerSize(containerSize), [containerSize, setContainerSize]);

  return (
    <main
      id="artwork-canvas-main"
      tabIndex={-1}
      ref={containerRef}
      className={"flex h-full flex-col"}
    >
      <ToolBar />
      <ArtworkCanvas />
    </main>
  );
}
