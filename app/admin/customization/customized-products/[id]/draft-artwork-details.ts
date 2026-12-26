"use client";

import { useEffect, useRef, useState } from "react";
import { useLatest } from "ahooks";
import type { PresentationArtwork } from "@/modules/customization/product-presentation-model";
import { readCustomizationDraftArtworkDetails } from "@/services/customization-bindings";

type Status = "ready" | "loading" | "error";
type Loaded = { key: string; artworks: PresentationArtwork[]; status: Status };
const keyFor = (productId: number, ids: number[]) =>
  JSON.stringify({ productId, ids: [...ids].sort((a, b) => a - b) });

export function hasDraftArtworkDetails(ids: number[], artworks: PresentationArtwork[]) {
  if (ids.length !== artworks.length) return false;
  const byId = new Map(artworks.map((artwork) => [artwork.id, artwork]));
  return ids.every((id) => {
    const a = byId.get(id);
    return (
      !!a &&
      Number.isFinite(a.width) &&
      a.width > 0 &&
      Number.isFinite(a.height) &&
      a.height > 0 &&
      a.templates.length > 0
    );
  });
}

/** Fetch only when selected actual design identities change; stale requests
 * never enable an editor for a removed/replaced association. */
export function useDraftArtworkDetails(
  productId: number,
  ids: number[],
  initial: PresentationArtwork[],
  enabled: boolean,
) {
  const key = keyFor(productId, ids);
  const [loaded, setLoaded] = useState<Loaded>(() => ({
    key,
    artworks: initial,
    status: hasDraftArtworkDetails(ids, initial) ? "ready" : "loading",
  }));
  const [revision, setRevision] = useState(0);
  const loadedRef = useLatest(loaded);
  const keyRef = useLatest(key);
  const refreshVersion = useRef(0);
  async function refreshArtwork(id: number) {
    if (!enabled || !ids.includes(id)) return;
    const version = ++refreshVersion.current;
    const previous = loadedRef.current;
    if (
      previous.key !== key ||
      previous.status !== "ready" ||
      !hasDraftArtworkDetails(ids, previous.artworks)
    ) {
      setLoaded({ key, artworks: [], status: "error" });
      setRevision((r) => r + 1);
      return;
    }
    setLoaded({ ...previous, status: "loading" });
    try {
      const result = await readCustomizationDraftArtworkDetails(productId, [id]);
      if (version !== refreshVersion.current || keyRef.current !== key) return;
      if (!result.ok || !hasDraftArtworkDetails([id], result.artworks))
        throw Error("Invalid design");
      setLoaded((current) => ({
        key,
        status: "ready",
        artworks: current.artworks.map((a) => (a.id === id ? result.artworks[0] : a)),
      }));
    } catch {
      if (version === refreshVersion.current && keyRef.current === key)
        setLoaded({ key, artworks: [], status: "error" });
    }
  }

  useEffect(() => {
    if (!enabled) return;
    const wanted = (JSON.parse(key) as { ids: number[] }).ids;
    if (loadedRef.current.key === key && loadedRef.current.status === "ready") return;
    if (!wanted.length) {
      setLoaded({ key, artworks: [], status: "ready" });
      return;
    }
    let ignore = false;
    setLoaded({ key, artworks: [], status: "loading" });
    void readCustomizationDraftArtworkDetails(productId, wanted)
      .then((result) => {
        if (ignore) return;
        if (result.ok && hasDraftArtworkDetails(wanted, result.artworks)) {
          setLoaded({ key, artworks: result.artworks, status: "ready" });
        } else setLoaded({ key, artworks: [], status: "error" });
      })
      .catch(() => {
        if (!ignore) setLoaded({ key, artworks: [], status: "error" });
      });
    return () => {
      ignore = true;
    };
    // Fetch for selected identities or explicit retry, not each result update.
  }, [productId, key, enabled, revision, loadedRef]);
  const status = loaded.key === key ? loaded.status : "loading";
  return {
    status,
    artworks: status === "ready" ? loaded.artworks : [],
    refreshArtwork,
    retry: () => setRevision((r) => r + 1),
  };
}
