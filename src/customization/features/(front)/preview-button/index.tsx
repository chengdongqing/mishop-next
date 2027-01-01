import { useArtworkEngine } from "@/contexts/artwork-engine";
import { LazyContainer } from "@pod/components";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { useFrontContext, type PreviewButtonInstance } from "@pod/contexts/front/FrontContext";
import { ICampaign, ICampaignProductImage } from "@pod/types/campaign";
import { createCampaignImage } from "@pod/utils/campaign/createCampaignImage";
import { useToggle } from "ahooks";
import { Button } from "antd";
import { Ref, useEffect, useImperativeHandle, useState } from "react";
import PreviewModal from "../preview-modal";

interface PreviewButtonProps {
  visible: boolean;
  campaign: ICampaign;
  productImage: ICampaignProductImage;
  images: ICampaignProductImage[];
  unavailable: boolean;
  ref?: Ref<PreviewButtonInstance>;
}

export default function PreviewButton(props: PreviewButtonProps) {
  const { layersRef, formGroupsRef, filteredArtworksRef, openByDrawer } = useFrontContext();
  const { langData } = useFormContext();
  const engine = useArtworkEngine();

  const [open, { toggle: toggleOpen }] = useToggle();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  function handlePreview(productImage: ICampaignProductImage = props.productImage) {
    setPreviewUrl(null);
    toggleOpen();

    setTimeout(async () => {
      const blob = (
        await createCampaignImage({
          artworks: filteredArtworksRef?.current || [],
          layers: layersRef?.current || [],
          formGroups: formGroupsRef?.current || [],
          productImage,
          quality: props.campaign.preview_image_quality || 0.8,
          engine,
        })
      ).campaign;
      setPreviewUrl(URL.createObjectURL(blob));
    }, 300);
  }

  /**
   * 显示指定商品图片的预览图片
   */
  useEffect(() => {
    window.requestPodPreviewByIndex = async function (index) {
      const image = props.images[index];
      if (image) {
        handlePreview(image);
      }
    };

    return () => {
      delete window.requestPodPreviewByIndex;
    };
  }, [...Object.values(props), engine]);

  /**
   * 添加到购物车
   */
  function addToCart() {
    toggleOpen();

    if (openByDrawer) {
      window.drawerAddToCart?.();
    } else {
      window.requestAddToCart?.();

      // 滚动到加购按钮
      const el =
        document.getElementById("addToCart") || document.getElementById("product-add-to-cart");
      el?.scrollIntoView({
        block: "center",
      });
    }
  }

  /**
   * 暴露给外部
   */
  useImperativeHandle(props.ref, () => ({
    preview: handlePreview,
  }));

  return (
    <div>
      {props.visible && (
        <Button
          ghost
          type={"primary"}
          className="mt-5 h-12! w-full! rounded-none! font-bold! hover:bg-[var(--color-primary)]! hover:text-white!"
          onClick={() => handlePreview()}
        >
          {langData?.translate.preview || "Preview"}
        </Button>
      )}

      <LazyContainer open={open}>
        <PreviewModal
          previewUrl={previewUrl}
          unavailable={props.unavailable}
          onCancel={toggleOpen}
          onConfirm={addToCart}
        />
      </LazyContainer>
    </div>
  );
}
