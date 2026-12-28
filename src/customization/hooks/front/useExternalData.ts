import { useQueryParams } from "@pod/hooks/useQueryParams";
import type { CSSProperties } from "react";

export function useExternalData() {
  const params = useQueryParams();
  const phpData = window.phpData;

  // 活动id
  const campaignId: number | string | undefined = phpData?.activity_id || params.id;

  // 商品id
  const productId: number | string | undefined = phpData?.product_id || params.productId;

  // 书写方向
  const direction = (
    phpData?.is_rtl || params.direction === "rtl" ? "rtl" : undefined
  ) as NonNullable<CSSProperties["direction"]>;

  // 是否预览模式
  const isPreview = params.preview === "3";

  return {
    campaignId: campaignId ? Number(campaignId) : undefined,
    productId: productId ? Number(productId) : undefined,
    direction,
    isPreview,
  };
}
