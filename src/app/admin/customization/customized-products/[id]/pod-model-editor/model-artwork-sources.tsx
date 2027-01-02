"use client";
import { useEffect, useState } from "react";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { fetchArtwork } from "@pod/services/artwork";
import normalizeArtwork from "@pod/utils/artwork/normalizeArtwork";
import type { IArtwork } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import { LayerFormBuilder } from "@pod/hooks/artwork/useFormItems";
type PreparedModelArtwork = { artwork: IArtwork; formGroups: IFormGroup[] };
/** Use the same default form builder as the storefront. Conditions based on a
 * selected option cannot be evaluated against an empty form-group array. */
export async function prepareModelArtwork(
  artwork: IArtwork,
): Promise<PreparedModelArtwork | undefined> {
  await normalizeArtwork(artwork);
  const template = artwork.templates[0];
  if (!template) return undefined;
  const builder = new LayerFormBuilder(
    template.layers,
    template.currency_symbol || "¥",
    artwork.clipart_categories ?? [],
    true,
    undefined,
    "ltr",
    undefined,
  );
  const formGroups = await builder.build();
  return { artwork, formGroups };
}

/** A draft artwork may have no saved raster preview. Render the real authored
 * template in the model editor's chosen engine; do not reference another
 * editor or product preview's DOM/engine. */
export function ModelArtworkSources() {
  "use no memo";
  const context = useMockupEditorContext().value;
  const { layers } = context;
  const ids = [
    ...new Set(
      layers.flatMap((layer) =>
        layer.type === "print" && layer.artwork_id ? [layer.artwork_id] : [],
      ),
    ),
  ].sort((a, b) => a - b);
  const key = JSON.stringify(ids);
  const [loaded, setLoaded] = useState<Map<number, PreparedModelArtwork>>(() => new Map());
  useEffect(() => {
    let current = true;
    const wanted = JSON.parse(key) as number[];
    void Promise.all(
      wanted.map(async (id) => {
        try {
          const artwork = (await fetchArtwork(id)).data;
          if (!artwork) return undefined;
          const prepared = await prepareModelArtwork(artwork);
          return prepared ? ([id, prepared] as const) : undefined;
        } catch {
          return undefined;
        }
      }),
    ).then((results) => {
      if (current) {
        const sources = new Map(
          results.filter(
            (entry): entry is readonly [number, PreparedModelArtwork] => entry !== undefined,
          ),
        );
        setLoaded(sources);
        context.artworkUnavailableIds = wanted.filter((id) => !sources.has(id));
      }
    });
    return () => {
      current = false;
    };
  }, [key, context]);
  return (
    <div
      aria-hidden="true"
      style={{ position: "absolute", left: -10000, top: 0, opacity: 0, pointerEvents: "none" }}
    >
      {ids.map((id) => {
        const prepared = loaded.get(id);
        const artwork = prepared?.artwork;
        const template = artwork?.templates[0];
        return artwork && template ? (
          <div key={id} style={{ width: artwork.width }}>
            <ArtworkMockup
              artwork={artwork}
              layers={template.layers}
              formGroups={prepared!.formGroups}
              idSuffix="_model"
            />
          </div>
        ) : null;
      })}
    </div>
  );
}
