import { loadFont } from "@pod/utils/text";
import { useEffect, useState } from "react";

/**
 * System fonts have no external URL and can be measured immediately. Export
 * embeds its own fonts in serialized SVG, so it also renders synchronously.
 * For a downloaded font, wait for the current family/URL, not a previous
 * request that may have completed after the user switched fonts.
 */
export function useArtworkFontReady(fontFamily?: string, fontUrl?: string, builtin = false) {
  const request = !builtin && fontFamily && fontUrl ? JSON.stringify([fontFamily, fontUrl]) : null;
  const [loadedRequest, setLoadedRequest] = useState<string | null>(null);

  useEffect(() => {
    if (builtin || !fontFamily || !fontUrl || !request) return;
    let cancelled = false;
    // loadFont falls back to the browser font if loading fails. Re-render so
    // wrapped text is still visible and measured with that fallback.
    const settle = () => {
      if (!cancelled) setLoadedRequest(request);
    };
    void loadFont(fontFamily, fontUrl).then(settle, settle);
    return () => {
      cancelled = true;
    };
  }, [builtin, fontFamily, fontUrl, request]);

  return builtin || !request || loadedRequest === request;
}
