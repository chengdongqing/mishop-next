import { fetchArtwork } from "@pod/services/artwork";
import { IArtwork } from "@pod/types/artwork";
import { ICampaign, ICampaignProduct } from "@pod/types/campaign";
import normalizeArtwork from "@pod/utils/artwork/normalizeArtwork";
import { useEffect, useRef, useState } from "react";
import isEqual from "lodash/isEqual";

/** Published designs are embedded in our campaign API; never load executable remote templates. */
export function useArtworks(
  campaign: ICampaign | null,
  product: ICampaignProduct | null,
  fromCache?: boolean,
  preserveUnchanged = false,
) {
  const [artworks, setArtworks] = useState<IArtwork[]>([]);
  const [loading, setLoading] = useState(false);
  const previous = useRef(new Map<number, { source: IArtwork; normalized: IArtwork }>());
  useEffect(() => {
    let canceled = false;
    setLoading(true);
    (async () => {
      const list: IArtwork[] = [];
      const next = new Map<number, { source: IArtwork; normalized: IArtwork }>();
      for (const template of product?.print || []) {
        if (canceled) return;
        if (!template) continue;
        const source = fromCache && template.template_config ? template.template_config : undefined;
        const cached = preserveUnchanged && source ? previous.current.get(source.id) : undefined;
        if (cached && isEqual(source, cached.source)) {
          next.set(cached.source.id, cached);
          list.push(cached.normalized);
          continue;
        }
        const data = source
          ? structuredClone(source)
          : (await fetchArtwork(template.template_id)).data;
        if (data) {
          await normalizeArtwork(data);
          if (preserveUnchanged && source) next.set(source.id, { source, normalized: data });
          list.push(data);
        }
      }
      if (!canceled) {
        previous.current = next;
        setArtworks(list);
      }
    })()
      .catch(() => {
        if (!canceled) setArtworks([]);
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [campaign, product, fromCache, preserveUnchanged]);
  return [artworks, loading] as const;
}
