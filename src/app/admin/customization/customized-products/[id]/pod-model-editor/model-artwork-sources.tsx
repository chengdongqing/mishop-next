"use client";
import { useEffect, useState } from "react";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { fetchArtwork } from "@pod/services/artwork";
import normalizeArtwork from "@pod/utils/artwork/normalizeArtwork";
import type { IArtwork } from "@pod/types/artwork";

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
  const [loaded, setLoaded] = useState<Map<number, IArtwork>>(() => new Map());
  useEffect(() => {
    let current = true;
    const wanted = JSON.parse(key) as number[];
    void Promise.all(
      wanted.map(async (id) => {
        try {
          const artwork = (await fetchArtwork(id)).data;
          if (!artwork) return undefined;
          await normalizeArtwork(artwork);
          return [id, artwork] as const;
        } catch {
          return undefined;
        }
      }),
    ).then((results) => {
      if (current) {
        const sources = new Map(
          results.filter(
            (entry): entry is readonly [number, IArtwork] =>
              entry !== undefined && !!entry[1].templates[0],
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
        const artwork = loaded.get(id);
        const template = artwork?.templates[0];
        return artwork && template ? (
          <div key={id} style={{ width: artwork.width }}>
            <ArtworkMockup
              artwork={artwork}
              layers={template.layers}
              formGroups={[]}
              idSuffix="_model"
            />
          </div>
        ) : null;
      })}
    </div>
  );
}
