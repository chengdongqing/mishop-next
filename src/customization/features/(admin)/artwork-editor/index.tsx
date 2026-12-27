import { useEditorT } from "@/i18n/admin/editor-client";
import { LazyContainer } from "@pod/components";
import {
  ArtworkEditorContext,
  useEditor,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IBasicArtwork } from "@pod/types/artwork";
import { useArtwork } from "@pod/hooks/artwork";
import ArtworkEditorLoading from "@pod/components/EditorWorkspace/ArtworkEditorLoading";
import ArtworkWorkspaceFrame from "@pod/components/EditorWorkspace/ArtworkWorkspaceFrame";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useEditorViewportSize } from "@pod/hooks/artwork/useEditorViewportSize";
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
  const [artwork] = useArtwork(artworkId);
  const navigate = useNavigate();

  return (
    <div data-editor-shell className="pod-artwork-editor">
      <a className="skip-link" href="#artwork-canvas-main">
        {editorT("跳到设计画布")}
      </a>
      <h1 className="sr-only">{editorT("设计编辑器")}</h1>
      {artworkId && (!artwork || Number(artwork.id) !== Number(artworkId)) ? (
        <ArtworkEditorLoading embedded />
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
      <ArtworkWorkspaceFrame
        previewOpen={showPreview}
        left={<LeftSide>{children}</LeftSide>}
        center={<ArtworkEditorMain />}
        right={<RightSide />}
      />
    </>
  );
}

function ArtworkEditorMain() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useEditorViewportSize(containerRef);
  const { setContainerSize } = useEditorActions();
  useLayoutEffect(() => setContainerSize(containerSize), [containerSize, setContainerSize]);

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
