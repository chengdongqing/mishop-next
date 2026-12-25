import { useQueryParams } from "@pod/hooks/useQueryParams";
import { ICampaign, ICampaignProduct } from "@pod/types/campaign";
import { useReactive } from "ahooks";
import { createContext, ReactNode, useContext, useEffect } from "react";

interface CampaignContext {
  campaign: Partial<ICampaign>;
  productIds: number[];
  artworkIds: number[];
  products: ICampaignProduct[];
  currentProductId: number | null;
  currentImageId: number | null;
}

const CampaignContext = createContext<{ value: CampaignContext } | null>(null);

export function useCampaignContext() {
  const ctx = useContext(CampaignContext);
  if (!ctx) {
    throw new Error("useCampaignContext must be used within CampaignProvider");
  }

  return ctx;
}

export function CampaignProvider({
  campaign,
  children,
}: {
  campaign: ICampaign | null;
  children: ReactNode;
}) {
  const contextValue = useReactive<CampaignContext>({
    campaign: {
      available_products_title: "AVAILABLE PRODUCTS",
      preview_image_quality: 0.8,
      open_by_drawer: 0,
    },
    productIds: [],
    artworkIds: [],
    products: [],
    currentProductId: null,
    currentImageId: null,
  });

  useEffect(() => {
    if (campaign) {
      contextValue.campaign = campaign;
      contextValue.productIds = campaign.products.map((item) => item.product_id);
    }
  }, [campaign]);

  const { productId } = useQueryParams();

  /**
   * 1.设置初始选中的商品id
   * 2.删除某个被选中的商品后自动选中其它商品
   */
  useEffect(() => {
    if (!contextValue.currentProductId && contextValue.productIds.length) {
      contextValue.currentProductId = productId ? Number(productId) : contextValue.productIds[0];
    }
  }, [contextValue.productIds, contextValue.productIds.length]);

  return <CampaignContext value={{ value: contextValue }}>{children}</CampaignContext>;
}
