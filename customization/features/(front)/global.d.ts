import { IArtwork } from "@pod/types/artwork";
import { ICampaignProductImage } from "@pod/types/campaign";

// 与前台交互相关的变量和函数
declare global {
  interface Window {
    pod_customizeFee: number;
    pod_hasPreviewBtn: boolean;
    pod_templateLength: number;
    pod_formGroupLength: number;
    pod_openByDrawer: boolean;
    phpData?: {
      activity_id?: number;
      product_id?: number;
      is_rtl?: boolean;
      lang?: string;
      currency_symbol?: string;
      currency_curr: { exchange_rate: number | string; currency_symbol: string };
    };
    templateConfig?: IArtwork;
    imageUploading?: boolean;

    onPodInitial?: (data: { artworkId: number; imageList: ICampaignProductImage[] }) => void;
    onPodOverLoading?: () => void;
    onPodSkuChange?: (skuId: number, unavailable?: boolean) => void;
    onPodImageChange?: (imageUrl: string) => void;
    requestPodPreviewByIndex?: (index: number) => void;
    requestPodPreviewJson?: (params: {
      validateOnly?: boolean;
      onSuccess?: (
        json?: import("@pod/hooks/front/usePreviewJson").CustomizationInformation,
      ) => void;
      onFail?: () => void;
    }) => void;
    onPodUploadChange?: (type: "uploadStart" | "uploadEnd") => void;
    onPodFormChange?: () => void;
    requestAddToCart?: (callbacks?: { onSuccess: () => void; onFail: () => void }) => void;
    drawerAddToCart?: () => void;
    onFormVisibleChange?: () => void;
  }
}
