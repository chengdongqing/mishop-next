import { z } from "zod";
import { maskPhone } from "@/lib/utils";

const rating = z.number().int().min(1).max(5);
const fields = z.object({
  content: z.string().max(10000).optional(),
  photoUrls: z.array(z.string().max(2048)).max(10).optional(),
  isAnonymous: z.boolean(),
});
export const productReviewInput = fields.omit({ photoUrls: true }).extend({ rating });
export const reviewPhotoLimits = {
  count: 10,
  fileBytes: 8 * 1024 * 1024,
  totalBytes: 18 * 1024 * 1024,
};
export const orderReviewInput = fields.extend({
  packagingRating: rating,
  speedRating: rating,
  serviceRating: rating,
});

export function reviewAuthor(
  anonymous: boolean,
  user: { id: number; name: string | null; avatarUrl: string | null; phone: string | null } | null,
) {
  if (anonymous || !user) return { id: 0, name: "匿名用户", avatarUrl: "/avatar.webp", phone: "" };
  const phone = maskPhone(user.phone);
  return {
    id: user.id,
    name: user.name ?? phone,
    avatarUrl: user.avatarUrl ?? "/avatar.webp",
    phone,
  };
}
