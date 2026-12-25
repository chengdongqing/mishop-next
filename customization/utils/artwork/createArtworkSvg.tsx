import { ArtworkMockup } from "@pod/components";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import { ImageLayer } from "@pod/layers";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import filterLayers from "@pod/utils/artwork/filterLayers";
import { fetchFileAsBase64 } from "@pod/utils/file";
import { cloneDeep } from "lodash";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

interface Props {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  isApplyRenderToCanvas?: boolean;
}

export default async function createArtworkSvg(props: Props) {
  const layers = cloneDeep(props.layers);
  // 将所有图片、字体等资源从远程地址转为base64形式的本地数据
  await Promise.all(
    filterLayers(layers, props.formGroups).map((layer) => {
      return convertLayerAssets(layer);
    }),
  );

  const div = document.createElement("div");
  const root = createRoot(div);
  flushSync(() => {
    root.render(<ArtworkMockup builtin {...props} layers={layers} />);
  });
  const innerHTML = div.innerHTML;
  root.unmount();

  return innerHTML;
}

async function convertLayerAssets(layer: IArtworkLayer) {
  const { tools, property } = layer;

  try {
    switch (layer.type) {
      case LayerType.IMAGE:
        // 图片地址
        switch (property.individuation_image?.option) {
          case ImageLayerOption.MAP:
            const map = property.map!;
            if (map.snapshot) {
              map.snapshot = await fetchFileAsBase64(map.snapshot);
            }
            if (map.showMarker) {
              map.markerIcon = await fetchFileAsBase64(map.markerIcon || ImageLayer.mapMarkerIcon);
            }
            break;
          case ImageLayerOption.IMAGE_TEXT:
            const it = property.imageText!;
            if (it.__char_urls?.length) {
              for (let i = 0; i < it.__char_urls.length; i++) {
                const url = it.__char_urls[i];
                it.__char_urls[i] = await fetchFileAsBase64(url);
              }
            }
            break;
        }
        const url = layer.__uploaded_url || layer.url;
        if (url) {
          layer.url = await fetchFileAsBase64(url);
        }

        // 自定义裁剪形状
        if (property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO) {
          const customShape = property.imageUpload?.customShape;
          if (customShape?.enabled) {
            if (customShape.type === 1 && customShape.libraryShapeUrl) {
              customShape.libraryShapeUrl = (await fetchFileAsBase64(customShape.libraryShapeUrl))!;
            } else if (customShape.type === 2 && customShape.uploadShapeUrl) {
              customShape.uploadShapeUrl = await fetchFileAsBase64(customShape.uploadShapeUrl);
            }
          }
        }
        break;
      case LayerType.TEXT:
      case LayerType.PARAGRAPH:
      case LayerType.NEON:
        // 字体文件
        if (tools.fontUrl) {
          tools.fontUrl = (await fetchFileAsBase64(tools.fontUrl))!;
        }

        // 文本背景
        const bp =
          layer.type === LayerType.TEXT ? layer.property.base_text : layer.property.base_paragraph;
        if (bp?.backgroundEnabled && bp.backgroundUrl) {
          bp.backgroundUrl = (await fetchFileAsBase64(bp.backgroundUrl))!;
        }
        break;
      case LayerType.CALENDAR:
        // 字体文件
        if (tools.fontUrl) {
          tools.fontUrl = (await fetchFileAsBase64(tools.fontUrl))!;
        }

        // 自定义图标
        const customImageUrl = property.calendar?.customImageUrl;
        if (customImageUrl) {
          property.calendar!.customImageUrl = (await fetchFileAsBase64(customImageUrl))!;
        }
    }
  } catch (e) {
    console.error("资源加载失败", layer.title, e);
  }
}
