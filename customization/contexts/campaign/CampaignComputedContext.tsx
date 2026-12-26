import { useCampaignContext } from "@pod/contexts/campaign/CampaignContext";
import { useImageSize } from "@pod/hooks/useImageSize";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { ICampaignProduct, ICampaignProductImage } from "@pod/types/campaign";
import { Size } from "@pod/types/common";
import { IFormGroup } from "@pod/types/preview";
import { IProductSku, IProductSkuPrice } from "@pod/types/product";
import {
  createContext,
  ReactNode,
  RefObject,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

interface CampaignComputedContext {
  // 当前选中的商品信息
  product: ICampaignProduct | null;
  // 当前选中的商品的设计列表
  artworks: IArtwork[];
  // 当前选中的商品的图片列表
  images: ICampaignProductImage[];
  // 当前选中的商品图片
  image: ICampaignProductImage | null;
  // 当前图片的大小
  imageSize?: Size;

  // 表单相关
  layersRef: RefObject<Record<number, IArtworkLayer[]>>;
  formGroupsRef: RefObject<Record<number, IFormGroup[]>>;
  filteredArtworksRef: RefObject<IArtwork[]>;

  // sku相关
  skuList: IProductSku[];
  currentSkuIds: number[];
  updateCurrentSkuIds: (ids: number[]) => void;
  currentSku: IProductSkuPrice | null;
}

const CampaignComputedContext = createContext<CampaignComputedContext | null>(null);

export function useOptionalCampaignComputedContext() {
  return useContext(CampaignComputedContext);
}

export function useCampaignComputedContext() {
  const ctx = useContext(CampaignComputedContext);
  if (!ctx) {
    throw new Error("useCampaignComputedContext must be used within CampaignComputedProvider");
  }

  return ctx;
}

export function CampaignComputedProvider({ children }: { children: ReactNode }) {
  const context = useCampaignContext().value;
  const { products, currentProductId, currentImageId } = context;

  // 当前选中的商品
  const [product, setProduct] = useState<ICampaignProduct | null>(null);
  useEffect(() => {
    startTransition(() => {
      const p =
        products.find((product) => {
          return product.id === currentProductId;
        }) || null;
      setProduct(p);
    });
  }, [products, products.length, currentProductId]);

  // 当前商品下属的设计id列表
  useEffect(() => {
    startTransition(() => {
      context.artworkIds =
        product?.print.map((print) => {
          return print.template_id;
        }) || [];
    });
  }, [product, context]);

  // 当前商品的设计列表
  const artworks = useMemo(() => product?.artworks || [], [product?.artworks]);
  // 当前商品的图片列表
  const images = useMemo(() => product?.images || [], [product?.images]);

  // 切换商品后设置图片id为商品下第一个图片
  useEffect(() => {
    context.currentImageId = product?.images?.[0]?.id || null;
  }, [product, context]);

  // 缓存上次有值的商品图片，切换商品的瞬间可能因为没获取到商品图片导致页面抖动
  const lastImage = useRef<ICampaignProductImage | null>(null);
  // 当前商品图片
  const image = useMemo(() => {
    const image = images.find((img) => img.id === currentImageId) || null;
    if (!image) {
      // 利用缓存的图片尽可能避免界面抖动
      return lastImage.current;
    }
    lastImage.current = image;
    return image;
  }, [images, currentImageId]);
  // 当前图片大小
  const imageSize = useImageSize(image?.image_url);

  const layersRef = useRef<CampaignComputedContext["layersRef"]["current"]>({});
  const formGroupsRef = useRef<CampaignComputedContext["formGroupsRef"]["current"]>({});
  const filteredArtworksRef = useRef<IArtwork[]>([]);

  const skuList = useMemo(() => {
    return (
      product?.skuList?.filter((item) => {
        return item.id && item.children.length;
      }) || []
    );
  }, [product]);
  // 当前选中的sku子项id列表
  const [currentSkuIds, updateCurrentSkuIds] = useState<number[]>([]);
  // 当前选中的sku
  const currentSku = useMemo(() => {
    const ids = currentSkuIds.join(",");
    return product?.skuPrice.find((item) => item.product_sku_ids === ids) || null;
  }, [currentSkuIds, product]);

  useEffect(() => {
    const ids = skuList.map((item) => item.children[0].id);
    updateCurrentSkuIds(ids);
  }, [skuList]);

  const contextValue: CampaignComputedContext = {
    product,
    artworks,
    images,
    image,
    imageSize,
    layersRef,
    formGroupsRef,
    filteredArtworksRef,
    skuList,
    currentSkuIds,
    updateCurrentSkuIds,
    currentSku,
  };

  return <CampaignComputedContext value={contextValue}>{children}</CampaignComputedContext>;
}
