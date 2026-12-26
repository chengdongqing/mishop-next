"use client";
import { useMemo } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { App, ConfigProvider } from "antd";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { artworkEditorTheme, darkArtworkEditorTheme } from "@pod/features/standalone/admin-theme";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
import type { PresentationArtwork } from "@/modules/customization/product-presentation-model";
import OriginalMockupEditor from "./pod-model-editor";
import { NativeModelSource } from "./pod-model-editor/campaign-source";
import { toPodModelLayers, fromPodModelLayers } from "./native-model-adapter";
export default function MockupEditor({
  value,
  artworks,
  initialMockupId,
  disabled,
  onCancel,
  onConfirm,
}: {
  value: NativeMockupComposition[];
  artworks: PresentationArtwork[];
  initialMockupId?: number;
  disabled: boolean;
  onCancel: () => void;
  onConfirm: (value: NativeMockupComposition[]) => void;
}) {
  const t = useAdminT();
  const editorTheme =
    useResolvedAdminAppearance() === "dark" ? darkArtworkEditorTheme : artworkEditorTheme;
  const { message } = App.useApp();
  const active = value.find((c) => c.id === initialMockupId);
  const layers = useMemo(
    () => (active ? toPodModelLayers(active, artworks) : []),
    [active, artworks],
  );
  const source = useMemo(
    () =>
      active
        ? {
            image: { image_url: active.imageUrl },
            imageSize: { width: active.width, height: active.height },
            artworks: artworks.map((a) => ({
              id: a.id,
              name: a.name,
              width: a.width,
              high: a.height,
              preview_image: a.previewUrl ?? "",
            })),
          }
        : null,
    [active, artworks],
  );
  if (!active || !source) return null;
  return (
    <NativeModelSource value={source}>
      <ConfigProvider
        // Match the design editor: position floating UI in viewport document coordinates.
        getPopupContainer={() => document.body}
        theme={{ ...editorTheme, token: { ...editorTheme.token, zIndexPopupBase: 1200 } }}
      >
        <OriginalMockupEditor
          key={active.id}
          open
          backgroundColor={active.backgroundColor}
          layers={layers}
          onCancel={onCancel}
          onOk={({ backgroundColor, layers }) => {
            if (disabled) return;
            try {
              const nativeLayers = fromPodModelLayers(layers);
              if (!nativeLayers.some((l) => l.type !== "image")) {
                message.error(t("binding.configurePrintAreaFirst"));
                return;
              }
              onConfirm(
                value.map((c) =>
                  c.id === active.id ? { ...c, backgroundColor, layers: nativeLayers } : c,
                ),
              );
            } catch {
              message.error(t("binding.previewFailed"));
            }
          }}
        />
      </ConfigProvider>
    </NativeModelSource>
  );
}
