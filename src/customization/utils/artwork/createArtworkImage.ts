import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
import { canvasToBlob, createCanvas } from "@pod/utils/file";

interface Props {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  useDelayImage?: boolean;
  createThumbnail?: boolean;
  quality?: number;
  rasterScale?: number;
}

/**
 * 根据定制化表单生成预览图片
 */
export default async function createArtworkImage({ createThumbnail, ...props }: Props): Promise<{
  original: Blob;
  thumbnail: Blob | null;
}> {
  // 渲染svg到canvas
  const canvas = await createArtworkCanvas(props);

  // 获取原图blob
  const originalBlob = await canvasToBlob(canvas, undefined, props.quality);
  let thumbnailBlob: Blob | null = null;

  // 生成缩略图
  if (createThumbnail) {
    const scale = canvas.width / 300;
    if (scale > 1) {
      const thumbnailCanvas = createCanvas(canvas.width / scale, canvas.height / scale);
      const thumbnailCtx = thumbnailCanvas.getContext("2d")!;
      thumbnailCtx.drawImage(
        canvas,
        0,
        0,
        canvas.width,
        canvas.height,
        0,
        0,
        thumbnailCanvas.width,
        thumbnailCanvas.height,
      );
      thumbnailBlob = await canvasToBlob(thumbnailCanvas);
    } else {
      thumbnailBlob = originalBlob;
    }
  }

  return {
    original: originalBlob,
    thumbnail: thumbnailBlob,
  };
}
