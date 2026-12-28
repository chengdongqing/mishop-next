import { expect, it } from "vite-plus/test";
import sharp from "sharp";
import { Ecc, QrCode } from "@rc-component/qrcode/lib/libs/qrcodegen";
import { qrImageDataUrl } from "./qr-image";
it("renders QR modules exactly with white quiet zone, never encoding the separate verification code", async () => {
  const payload = "mishop://login?challenge=" + "a".repeat(64);
  const url = await qrImageDataUrl(payload);
  expect(url).toMatch(/^data:image\/png;base64,/);
  const { data, info } = await sharp(Buffer.from(url.split(",")[1], "base64"))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const qr = QrCode.encodeText(payload, Ecc.MEDIUM);
  expect(info.width).toBe((qr.size + 8) * 6);
  expect(info.height).toBe(info.width);
  for (let y = -4; y < qr.size + 4; y++)
    for (let x = -4; x < qr.size + 4; x++) {
      const expected = qr.getModule(x, y) ? 0 : 255;
      if (data[((y + 4) * 6 + 3) * info.width + (x + 4) * 6 + 3] !== expected)
        throw Error("Invalid QR pixel or quiet zone");
    }
  await expect(qrImageDataUrl(payload + "&code=123456")).rejects.toThrow();
});
