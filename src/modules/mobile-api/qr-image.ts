import "server-only";
import { Ecc, QrCode } from "@rc-component/qrcode/lib/libs/qrcodegen";
import sharp from "sharp";

/** Same pinned QR encoder as Ant Design. Render integer-sized modules and the
 * QR specification's four-module quiet zone; never send the confirmation code
 * or cookie secret to the image encoder. */
export async function qrImageDataUrl(payload: string) {
  if (!/^mishop:\/\/login\?challenge=[a-f0-9]{64}$/.test(payload))
    throw Error("Invalid QR challenge payload");
  const qr = QrCode.encodeText(payload, Ecc.MEDIUM);
  const margin = 4,
    scale = 6,
    width = (qr.size + margin * 2) * scale;
  const pixels = Buffer.alloc(width * width, 255);
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (!qr.getModule(x, y)) continue;
      for (let dy = 0; dy < scale; dy++) {
        const start = (y * scale + margin * scale + dy) * width + (x + margin) * scale;
        pixels.fill(0, start, start + scale);
      }
    }
  }
  const png = await sharp(pixels, { raw: { width, height: width, channels: 1 } })
    .png()
    .toBuffer();
  return "data:image/png;base64," + png.toString("base64");
}
