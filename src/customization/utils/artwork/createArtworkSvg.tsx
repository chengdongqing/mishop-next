import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import filterLayers from "@pod/utils/artwork/filterLayers";
import { convertLayerAssets } from "./artwork-raster-assets";
import { cloneDeep } from "lodash";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

interface Props {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  isApplyRenderToCanvas?: boolean;
  strictAssets?: boolean;
}

export default async function createArtworkSvg(props: Props) {
  const layers = cloneDeep(props.layers);
  // 将所有图片、字体等资源从远程地址转为base64形式的本地数据
  await Promise.all(
    filterLayers(layers, props.formGroups).map((layer) => {
      return convertLayerAssets(layer, props.strictAssets ?? false);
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
