"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { ImagePicker, LazyContainer } from "@pod/components";
import { useCampaignComputedContext } from "../campaign-source";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import type { ICampaignLayer } from "@pod/types/campaign";
import { IArtworkImage } from "@pod/types/artwork";
import { verifyMockupImage } from "@/modules/customization/native-mockup-readiness";
import type { EditorArtwork } from "../campaign-source";
import { App } from "antd";
import { Size } from "@pod/types/common";
import { generateId } from "@pod/utils/common";
import { GatewayOutlined, PictureOutlined } from "@ant-design/icons";
import { useLatest, useToggle } from "ahooks";
import { Button, Dropdown, Row, Space } from "antd";
import { useMemo } from "react";

export default function ActionBar() {
  const t = useAdminT();
  const { value: context, history } = useMockupEditorContext();
  const { message } = App.useApp();
  const { layers } = context;
  const { artworks, imageSize } = useCampaignComputedContext();
  const [imagePickerOpen, { toggle: toggleImagePicker }] = useToggle();

  /**
   * 添加图片
   */
  async function confirmImage(images: IArtworkImage[]) {
    toggleImagePicker();

    if (!imageSize) {
      return;
    }

    const verified: Omit<ICampaignLayer, "id">[] = [];
    for (const image of images) {
      const widthValue = Number(image.width),
        heightValue = Number(image.height);
      if (
        !/^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(
          image.image_url,
        ) ||
        !Number.isSafeInteger(widthValue) ||
        !Number.isSafeInteger(heightValue) ||
        widthValue < 1 ||
        heightValue < 1 ||
        widthValue > 12000 ||
        heightValue > 12000 ||
        widthValue * heightValue > 40000000
      ) {
        message.error(t("binding.mockupUploadFailed"));
        continue;
      }
      try {
        await verifyMockupImage({ url: image.image_url, width: widthValue, height: heightValue });
      } catch {
        message.error(t("binding.mockupUploadFailed"));
        continue;
      }
      // 宽高超出商品图片时进行缩放
      const { width, height } = adjustSize(Number(image.width), Number(image.height), imageSize);

      verified.push({
        title: image.name || image.createtime.toString(),
        visible: true,
        type: "image",
        url: image.image_url,
        nativeImageWidth: widthValue,
        nativeImageHeight: heightValue,
        rect: {
          angle: 0,
          width,
          height,
          top: (imageSize.height - height) / 2,
          left: (imageSize.width - width) / 2,
        },
      });
    }

    history.edit(() => {
      for (const image of verified) {
        if (context.layers.length >= 100) break;
        let id = generateId();
        while (!id || context.layers.some((layer) => layer.id === id)) id = generateId();
        context.layers.unshift({ ...image, id });
        context.currentLayerId = id;
      }
    });
  }

  /**
   * 添加打印区域
   */
  function addArtwork(artwork: EditorArtwork) {
    if (!imageSize) {
      return;
    }

    // 宽高超过商品图片时进行缩放
    const { width, height } = adjustSize(artwork.width, artwork.high, imageSize);

    history.edit(() => {
      if (context.layers.length >= 100) return;
      let id = generateId();
      while (!id || context.layers.some((l) => l.id === id)) id = generateId();
      context.layers.unshift({
        id,
        title: artwork.name,
        visible: true,
        type: "print",
        url: artwork.preview_image,
        artwork_id: artwork.id,
        rect: {
          angle: 0,
          width,
          height,
          top: (imageSize.height - height) / 2,
          left: (imageSize.width - width) / 2,
        },
      });

      context.currentLayerId = id;
    });
  }

  /**
   * 调整宽高到合适的大小
   */
  function adjustSize(width: number, height: number, productImageSize: Size) {
    if (width > productImageSize.width * 0.6) {
      const scale = (productImageSize.width / width) * 0.6;
      width *= scale;
      height *= scale;
    }
    if (height > productImageSize.height * 0.6) {
      const scale = (productImageSize.height / height) * 0.6;
      width *= scale;
      height *= scale;
    }

    return { width, height };
  }

  const addArtworkRef = useLatest(addArtwork);
  const artworkOptions = useMemo(() => {
    return artworks.map((artwork) => {
      return {
        key: artwork.id,
        label: (
          <div className="flex items-center gap-[6px] min-w-0 text-inherit">
            <span className="min-w-0 flex-1 truncate" title={artwork.name}>
              {artwork.name}
            </span>
            <span className="flex-none whitespace-nowrap text-inherit">
              ({artwork.width}x{artwork.high})
            </span>
          </div>
        ),
        onClick() {
          addArtworkRef.current(artwork);
        },
      };
    });
  }, [artworks]);

  return (
    <Row
      justify={"center"}
      className="py-[20px] px-[10px] text-center"
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <Space wrap>
        <Dropdown
          trigger={["click"]}
          placement="bottomLeft"
          styles={{ root: { width: 240, maxWidth: "calc(100vw - 24px)" } }}
          menu={{
            items: artworkOptions,
            style: { maxHeight: "min(360px, 60vh)", overflowY: "auto" },
          }}
        >
          <Button
            type={"primary"}
            icon={<GatewayOutlined />}
            disabled={!artworks.length || layers.length >= 100}
          >
            {t("binding.mockupAddLayer")}
          </Button>
        </Dropdown>
        <Button
          icon={<PictureOutlined />}
          disabled={layers.length >= 100}
          onClick={toggleImagePicker}
        >
          {t("binding.addImage")}
        </Button>
      </Space>

      <LazyContainer open={imagePickerOpen}>
        <ImagePicker
          type={"campaign"}
          zIndex={1200}
          onCancel={toggleImagePicker}
          onSelect={confirmImage}
        />
      </LazyContainer>
    </Row>
  );
}
