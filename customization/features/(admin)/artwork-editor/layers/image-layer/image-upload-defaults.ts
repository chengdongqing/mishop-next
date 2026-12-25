import type { ImageUploadOption } from "@pod/types/artwork";

/** Complete the upload configuration without overwriting imported or existing values. */
export function ensureImageUploadSettings(property: { imageUpload?: Partial<ImageUploadOption> }) {
  const imageUpload = (property.imageUpload ??= {});
  imageUpload.type ??= 2;
  imageUpload.minimumSize ??= { enabled: false };
  imageUpload.customShape ??= { enabled: false, type: 2 };
  imageUpload.imageEffectSet ??= {
    imageEffectList: [],
    imageEffects: [],
    original_img_url: "",
  };
  imageUpload.uploadStyle ??= {
    enabled: false,
    type: 1,
    libraryImageUrl: "/pod-upload/1.svg",
    uploadImageUrl: "",
  };
}
