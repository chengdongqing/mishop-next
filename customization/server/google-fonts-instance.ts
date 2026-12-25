import "server-only";
import { createGoogleFontsService } from "./google-fonts";
import { getMedia, putMedia } from "./store";

/** Shared authenticated catalog and immutable asset cache for admin tools
 * and authorized importer jobs. No key or provider URL leaves this service. */
export const googleFonts = createGoogleFontsService({
  apiKey: () => process.env.GOOGLE_FONTS_API_KEY,
  readAsset: getMedia,
  writeAsset: putMedia,
});
