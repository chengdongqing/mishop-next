import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import { getArtworkRasterSize } from "@pod/utils/artwork/artworkRasterSize";
import createArtworkSvg from "@pod/utils/artwork/createArtworkSvg";
import { is_iOS } from "@pod/utils/common";
import { createCanvas } from "@pod/utils/file";

interface Props {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  isApplyRenderToCanvas?: boolean;
  rasterScale?: number;
  strictAssets?: boolean;
}

/**
 * svg转canvas
 */
export default async function createArtworkCanvas(
  { rasterScale = 1, ...props }: Props,
  sourceImage?: HTMLImageElement,
) {
  const image = sourceImage || (await createArtworkImage(props));

  const { artwork } = props;
  const { width, height } = getArtworkRasterSize(artwork.width, artwork.high, rasterScale);

  // 创建canvas
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  // 将image绘制到canvas上
  ctx.drawImage(image, 0, 0, width, height);

  return canvas;
}

export async function createArtworkImage(props: Props) {
  // 创建svg
  const svgString = await createArtworkSvg(props);
  // 将svg内容转为blob对象
  const blob = new Blob([svgString], {
    type: "image/svg+xml",
  });

  // 使用 Blob URL 避免对整个 SVG 再做一次 Base64 编码
  const url = URL.createObjectURL(blob);

  try {
    // 将svg数据加载到image对象
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        setTimeout(
          () => {
            resolve(image);
          },
          is_iOS ? 200 : 0,
        );
      };
      image.onerror = reject;
      image.src = url;
    });
  } finally {
    // 加载完成（包括 iOS 延时）或失败后释放 Blob URL
    URL.revokeObjectURL(url);
  }
}
