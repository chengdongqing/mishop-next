"use client";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { App, ConfigProvider } from "antd";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import ArtworkEditorLoading from "@pod/components/EditorWorkspace/ArtworkEditorLoading";
import { useAdminT } from "@/i18n/admin/client";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { artworkEditorTheme, darkArtworkEditorTheme } from "@pod/features/standalone/admin-theme";
import { EditorDialog } from "@pod/components/EditorWorkspace/EditorDialog";
import { EmbeddedArtworkNavigationProvider, type NavigateFunction } from "@pod/routing/navigation";
import type { IBasicArtwork } from "@pod/types/artwork";
const ArtworkEditor = dynamic(() => import("@pod/features/(admin)/artwork-editor"), {
  ssr: false,
  loading: () => <ArtworkEditorLoading />,
});
const LayerEditor = dynamic(() => import("@pod/features/(admin)/artwork-editor/layers"), {
  ssr: false,
  loading: () => <AdminSkeleton variant="layer" />,
});

/** The original POD full-screen editor, hosted in the same detail document.
 * Its layer navigation stays local; header cancel/save-close controls retain
 * the shared editor's unsaved-change confirmation. */
export default function ArtworkEditorModal({
  productId,
  artworkId,
  onClose,
  onSaved,
}: {
  productId: number;
  artworkId: number;
  onClose: () => void;
  onSaved: (artwork: IBasicArtwork) => void;
}) {
  const t = useAdminT();
  const [layerId, setLayerId] = useState<string>();
  const appearance = useResolvedAdminAppearance();
  const theme = appearance === "dark" ? darkArtworkEditorTheme : artworkEditorTheme;
  const campaignPath = "/campaigns/" + productId;
  const base = campaignPath + "/artworks/" + artworkId;
  const navigate: NavigateFunction = useCallback(
    (to) => {
      if (typeof to === "number") {
        if (to < 0) setLayerId(undefined);
        return;
      }
      const path = to.split(/[?#]/)[0];
      if (path === campaignPath || path === "/artworks") {
        onClose();
        return;
      }
      if (path === base) {
        setLayerId(undefined);
        return;
      }
      const layer = path.startsWith(base + "/") ? path.slice(base.length + 1) : path;
      if (/^\d+$/.test(layer)) setLayerId(layer);
    },
    [base, campaignPath, onClose],
  );
  const value = useMemo(
    () => ({
      params: { id: String(productId), artworkId: String(artworkId), layerId },
      pathname: base + (layerId ? "/" + layerId : ""),
      navigate,
    }),
    [productId, artworkId, layerId, base, navigate],
  );
  return (
    <ConfigProvider
      getPopupContainer={() => document.body}
      theme={{ ...theme, token: { ...theme.token, zIndexPopupBase: 1200 } }}
    >
      <EditorDialog
        open
        title={t("binding.edit")}
        contentProps={{ "data-artwork-editor-modal": "" }}
      >
        <App>
          <EmbeddedArtworkNavigationProvider value={value}>
            <ArtworkEditor onSaved={onSaved}>{layerId && <LayerEditor />}</ArtworkEditor>
          </EmbeddedArtworkNavigationProvider>
        </App>
      </EditorDialog>
    </ConfigProvider>
  );
}
