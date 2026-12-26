import ImageGroup, {
  type BaseImageProps as ChoiceImage,
  type ImageGroupProps,
} from "../image-group";

export interface BaseImageProps<T> extends ChoiceImage<T> {
  thumb_image_name?: string;
}

/** Same editor choice UI, with the existing upload-style caption and selection behavior. */
export default function UploadImageGroup<
  T extends BaseImageProps<string | number>,
  V extends string | number | (string | number)[],
>(props: ImageGroupProps<T, V>) {
  return (
    <ImageGroup {...props} ignoreSameSingleSelection getCaption={(item) => item.thumb_image_name} />
  );
}
