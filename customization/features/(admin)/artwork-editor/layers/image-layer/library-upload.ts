import { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";

const thumb_image_name = ["默认", "全身", "半身", "合照", "宠物"];

const libraryUpload: BaseImageProps<string>[] = Array(5)
  .fill(null)
  .map((_, index) => {
    const src = `/pod-upload/${index + 1}.svg`;
    return {
      id: src,
      thumb_image_url: src,
      thumb_image_name: thumb_image_name[index],
    };
  });

export default libraryUpload;
