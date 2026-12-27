import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useEditorT } from "@/i18n/admin/editor-client";
import {
  selectCurrentLayer,
  selectLayers,
  useEditor,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import { usePersonalizeStatusChange } from "@pod/hooks/artwork/usePersonalizeStatusChange";
import { IArtworkLayer } from "@pod/types/artwork";
import { ChevronLeftIcon } from "@heroicons/react/24/outline";
import { ConfigProvider } from "antd";
import { useShallow } from "zustand/react/shallow";
import classNames from "classnames";
import { memo, useEffect } from "react";
import { useNavigate, useParams, useLocation } from "@pod/routing/navigation";
import { AdditionalOptionLayerCollapse } from "./additional-option-layer";
import { AdditionalProductLayerCollapse } from "./additional-product-layer";
import { CalendarLayerCollapse } from "./calendar-layer";
import { ColorLayerCollapse } from "./color-layer";
import { ImageLayerCollapse } from "./image-layer";
import { MusicLayerCollapse } from "./music-layer";
import { NeonLayerCollapse } from "./neon-layer";
import { ParagraphLayerCollapse } from "./paragraph-layer";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";
import { TextLayerCollapse } from "./text-layer";

const layerPanelTheme = {
  components: {
    Collapse: {
      contentPadding: 12,
    },
  },
};

export default function LayersPage() {
  const artworkId = useEditor((state) => state.artwork?.id);
  const { setSelection } = useEditorActions();
  const currentLayer = useEditor(
    useShallow((state) => {
      const layer = selectCurrentLayer(state);
      return { id: layer?.id, title: layer?.title, type: layer?.type };
    }),
  );
  const navigate = useNavigate();
  const { layerId } = useParams();
  const templateId = useEditor((state) => state.currentTemplateId);
  const hasRouteLayer = useEditor((state) =>
    selectLayers(state).some((layer) => layer.id === Number(layerId)),
  );
  const { pathname } = useLocation();

  useEffect(() => {
    if (layerId && artworkId) {
      if (hasRouteLayer) {
        setSelection({ currentLayerId: Number(layerId) });
      } else {
        // 找不到对应图层则返回到上一级
        navigate(pathname.slice(0, pathname.lastIndexOf("/")), {
          replace: true,
        });
      }
    }
  }, [layerId, templateId, hasRouteLayer, artworkId, setSelection, navigate, pathname]);

  usePersonalizeStatusChange();
  const activeLayer = currentLayer?.id === Number(layerId) ? currentLayer : null;

  return (
    <div className={styles.editor} key={layerId}>
      {activeLayer ? (
        <>
          <LayerHeader title={activeLayer.title || ""} />
          <ConfigProvider theme={layerPanelTheme}>
            {renderLayerCollapse(activeLayer.type)}
          </ConfigProvider>
        </>
      ) : (
        <AdminSkeleton variant="layer" />
      )}
    </div>
  );
}

const LayerHeader = memo(function LayerHeader({ title }: { title: string }) {
  const editorT = useEditorT();

  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className={styles.header}>
      <button
        type="button"
        aria-label={editorT("返回图层列表")}
        className={styles.backButton}
        onClick={() =>
          navigate(pathname.slice(0, pathname.lastIndexOf("/")), {
            replace: true,
          })
        }
      >
        <ChevronLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
      </button>

      <div className={classNames(styles.headerTitle, "text-ellipsis")} title={title}>
        {title}
      </div>
    </div>
  );
});

function renderLayerCollapse(type: IArtworkLayer["type"] | undefined) {
  switch (type) {
    case LayerType.IMAGE:
      return <ImageLayerCollapse />;
    case LayerType.TEXT:
      return <TextLayerCollapse />;
    case LayerType.PARAGRAPH:
      return <ParagraphLayerCollapse />;
    case LayerType.OPTION:
      return <AdditionalOptionLayerCollapse />;
    case LayerType.PRODUCT:
      return <AdditionalProductLayerCollapse />;
    case LayerType.COLOR:
      return <ColorLayerCollapse />;
    case LayerType.MUSIC:
      return <MusicLayerCollapse />;
    case LayerType.CALENDAR:
      return <CalendarLayerCollapse />;
    case LayerType.NEON:
      return <NeonLayerCollapse />;
    default:
      return null;
  }
}
