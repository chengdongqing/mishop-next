"use client";

import PreviewCanvasSkeleton from "@pod/components/PreviewCanvasSkeleton";
import { useState, type ReactNode } from "react";

type PreviewScene = { id: number; name: string; width: number; height: number };
type PreviewExport = { id: number; name: string; url: string };

/** Keep each generated result within its existing proportional slot, including
 * decoding time. The image and skeleton crossfade without a layout change. */
function PreviewSlot({
  scene,
  item,
  loadingLabel,
  errorLabel,
  showCaptions,
  renderAction,
}: {
  scene: PreviewScene;
  item?: PreviewExport;
  loadingLabel: string;
  errorLabel: string;
  showCaptions: boolean;
  renderAction?: (item: PreviewExport) => ReactNode;
}) {
  const [decodedUrl, setDecodedUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");
  const ready = !!item && decodedUrl === item.url;
  const failed = !!item && failedUrl === item.url;
  const pending = !ready && !failed;
  return (
    <figure className="min-w-0">
      <div
        className="relative w-full overflow-hidden rounded-lg"
        style={{ aspectRatio: scene.width / scene.height }}
        aria-busy={pending}
        data-native-preview-image-slot
      >
        {!failed && (
          <div
            className={`pointer-events-none absolute inset-0 grid place-items-center bg-[var(--color-bg-secondary)] transition-opacity duration-150 motion-reduce:transition-none ${ready ? "opacity-0" : "opacity-100"}`}
            role={pending ? "status" : undefined}
            aria-label={pending ? loadingLabel : undefined}
            aria-hidden={ready || undefined}
            data-native-preview-image-skeleton={pending ? "" : undefined}
          >
            <PreviewCanvasSkeleton />
          </div>
        )}
        {item && !failed && (
          /* Generated object URLs cannot be optimized by Next Image. */
          <img
            src={item.url}
            alt={item.name}
            aria-hidden={!ready || undefined}
            className={`absolute inset-0 size-full object-contain transition-opacity duration-150 motion-reduce:transition-none ${ready ? "opacity-100" : "opacity-0"}`}
            onLoad={async (event) => {
              const image = event.currentTarget;
              try {
                await image.decode?.();
              } catch {
                if (!image.naturalWidth) {
                  setFailedUrl(item.url);
                  return;
                }
              }
              setDecodedUrl(item.url);
            }}
            onError={() => setFailedUrl(item.url)}
          />
        )}
        {ready && item && renderAction?.(item)}
        {failed && (
          <div
            role="alert"
            className="absolute inset-0 grid place-items-center bg-[var(--color-bg-secondary)] p-4 text-sm text-[var(--color-error)]"
          >
            {errorLabel}
          </div>
        )}
      </div>
      {ready && showCaptions && <figcaption>{item?.name} · PNG</figcaption>}
    </figure>
  );
}

export default function NativePreviewImages({
  scenes,
  exports,
  busy,
  loadingLabel,
  errorLabel,
  showCaptions = false,
  renderAction,
}: {
  scenes: readonly PreviewScene[];
  exports: readonly PreviewExport[];
  busy: boolean;
  loadingLabel: string;
  errorLabel: string;
  showCaptions?: boolean;
  renderAction?: (item: PreviewExport) => ReactNode;
}) {
  const generated = new Map(exports.map((item) => [item.id, item]));
  const visible = scenes.filter((scene) => busy || generated.has(scene.id));
  return (
    <div className="grid gap-4" aria-busy={busy}>
      {visible.map((scene) => (
        <PreviewSlot
          key={scene.id}
          scene={scene}
          item={generated.get(scene.id)}
          loadingLabel={loadingLabel}
          errorLabel={errorLabel}
          showCaptions={showCaptions}
          renderAction={renderAction}
        />
      ))}
    </div>
  );
}
