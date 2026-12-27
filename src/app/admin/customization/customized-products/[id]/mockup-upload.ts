import { uploadFile } from "@pod/services/common";

export async function uploadMockupAsset(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error("PNG/JPEG/WebP ≤8MB");
  const image = await createImageBitmap(file);
  const width = image.width,
    height = image.height;
  image.close();
  if (width > 12000 || height > 12000 || width * height > 40_000_000)
    throw Error("Image dimensions exceed limit");
  const { data } = await uploadFile(file);
  if (!data?.url) throw Error("Image upload failed");
  return { width, height, imageUrl: data.url };
}
