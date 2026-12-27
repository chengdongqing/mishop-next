import { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";

const libraryShapes: BaseImageProps<string>[] = Array(45)
  .fill(null)
  .map((_, index) => {
    const src = `/pod-shapes/${index + 1}.svg`;
    return {
      id: src,
      thumb_image_url: src,
    };
  });

export default libraryShapes;
