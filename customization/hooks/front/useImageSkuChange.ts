import { IArtwork } from "@pod/types/artwork";
import { ICampaign, ICampaignProductImage } from "@pod/types/campaign";
import { useEffect, useMemo, useState } from "react";

interface UseImageSkuChangeProps {
  campaign: ICampaign | null;
  artwork: IArtwork | null;
  images: ICampaignProductImage[];
  setCurrentImageId: (id: number) => void;
  currentImage: ICampaignProductImage | null;
}

export function useImageSkuChange({
  campaign,
  artwork,
  images,
  currentImage,
  setCurrentImageId,
}: UseImageSkuChangeProps) {
  const [skuId, setSkuId] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    window.onPodSkuChange = function (skuId, unavailable = false) {
      setSkuId(skuId);
      setUnavailable(unavailable);
    };

    if (artwork && images.length) {
      window.onPodInitial?.({
        artworkId: artwork.id,
        imageList: images,
      });
    }

    return () => {
      delete window.onPodSkuChange;
    };
  }, [campaign, artwork, images]);

  /**
   * sku变化后，切换到对应的商品图片
   */
  useEffect(() => {
    if (!skuId) return;

    const image = images.find((item) =>
      item.sku_ids
        ?.split(",")
        .map((skuId) => Number(skuId))
        .includes(skuId),
    );
    if (image) {
      setCurrentImageId(image.id);
    }
  }, [skuId, images]);

  useEffect(() => {
    window.onPodImageChange = function (imageUrl: string) {
      const image = images.find((item) => item.image_url === imageUrl);
      if (image) {
        setCurrentImageId(image.id);
      }
    };

    return () => {
      delete window.onPodImageChange;
    };
  }, [images]);

  const shouldSwitchImage = useMemo(() => {
    return !!skuId && !currentImage?.sku_ids?.split(",").map(Number).includes(skuId);
  }, [currentImage, skuId]);

  function restoreImageIfNeed() {
    if (shouldSwitchImage && skuId) {
      const activeImage = images.find((item) => {
        if (item.sku_ids?.split(",").map(Number).includes(skuId)) {
          return true;
        }
      });

      const image = images.find((item) => {
        return item.image_url === activeImage?.image_url;
      });
      if (image) {
        setCurrentImageId(image.id);
        // 触发前台切换图片
        window.onPodFormChange?.();
      }
    }
  }

  return { skuId, unavailable, restoreImageIfNeed };
}
