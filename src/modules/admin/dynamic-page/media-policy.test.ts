import { expect, it } from "vite-plus/test";
import {
  allowedDynamicMedia,
  allowedDynamicCss,
  allowedDynamicSnapshotMedia,
  XIAOMI_MEDIA_PREFIX,
} from "./media-policy";
it("accepts HTTPS and inline images while restricting video sources", () => {
  expect(
    allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "14554.png?x-fds-process=image/resize,q_90", "image"),
  ).toBe(true);
  expect(allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "video_show.mp4", "video")).toBe(true);
  expect(allowedDynamicMedia("https://images.example.com/render?id=18", "image")).toBe(true);
  expect(allowedDynamicMedia("https://images.example.com/demo.mp4", "video")).toBe(false);
  expect(allowedDynamicMedia("javascript:alert(1)", "image")).toBe(false);
  expect(allowedDynamicMedia(XIAOMI_MEDIA_PREFIX + "video_show.mp4", "image")).toBe(false);
  expect(allowedDynamicMedia("data:image/svg+xml,%3Csvg%3E", "image")).toBe(true);
  expect(
    allowedDynamicMedia(
      "https://user:secret@cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/h.jpg",
      "image",
    ),
  ).toBe(false);
  expect(
    allowedDynamicMedia(XIAOMI_MEDIA_PREFIX.replace("https:", "http:") + "h.jpg", "image"),
  ).toBe(false);
});
it("validates literal CSS URLs and HTML image/video attrs, rejects unauthorized resources", () => {
  expect(
    allowedDynamicCss(
      `p{background:url("${XIAOMI_MEDIA_PREFIX}14554.png?x-fds-process=image/resize,q_90")}`,
    ),
  ).toBe(true);
  expect(allowedDynamicCss("p{background:url(https://unrelated.invalid/h.jpg)}")).toBe(true);
  expect(
    allowedDynamicSnapshotMedia(
      `<img src="${XIAOMI_MEDIA_PREFIX}3.jpg?x=1&amp;y=2"><video src="${XIAOMI_MEDIA_PREFIX}video_show.mp4"></video>`,
    ),
  ).toBe(true);
  expect(allowedDynamicSnapshotMedia('<img src="https://unrelated.invalid/h.jpg">')).toBe(true);
  expect(allowedDynamicSnapshotMedia(`<a href="${XIAOMI_MEDIA_PREFIX}3.jpg">link</a>`)).toBe(false);
  expect(
    allowedDynamicSnapshotMedia(`<audio src="${XIAOMI_MEDIA_PREFIX}video_show.mp4"></audio>`),
  ).toBe(false);
});
