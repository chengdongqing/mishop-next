import { fetchArtwork } from "@pod/services/artwork";
import { IArtwork } from "@pod/types/artwork";
import { ICampaign, ICampaignProduct } from "@pod/types/campaign";
import normalizeArtwork from "@pod/utils/artwork/normalizeArtwork";
import { useEffect, useState } from "react";

/** Published designs are embedded in our campaign API; never load executable remote templates. */
export function useArtworks(
  campaign: ICampaign | null,
  product: ICampaignProduct | null,
  fromCache?: boolean,
) {
  const [artworks, setArtworks] = useState<IArtwork[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let canceled = false;
    setLoading(true);
    (async () => {
      const list: IArtwork[] = [];
      for (const template of product?.print || []) {
        if (!template) continue;
        const data =
          fromCache && template.template_config
            ? structuredClone(template.template_config)
            : (await fetchArtwork(template.template_id)).data;
        if (data) {
          await normalizeArtwork(data);
          list.push(data);
        }
      }
      if (!canceled) setArtworks(list);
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
  }, [campaign, product, fromCache]);
  return [artworks, loading] as const;
}
