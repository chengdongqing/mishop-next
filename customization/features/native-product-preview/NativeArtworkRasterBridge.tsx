"use client";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
} from "react";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
export type NativeArtworkRaster = (
  artworkId: number,
) => Promise<HTMLCanvasElement | OffscreenCanvas>;
export const NativeArtworkRasterContext =
  createContext<MutableRefObject<NativeArtworkRaster | null> | null>(null);
/** Capture the actual native form/condition engine's current artwork. Reuses
 * native SVG serialization + embedded font/image + Blob Canvas, never a screenshot. */
export default function NativeArtworkRasterBridge() {
  const registerRef = useContext(NativeArtworkRasterContext);
  const context = useFrontContext();
  const latest = useRef(context);
  useLayoutEffect(() => {
    latest.current = context;
  }, [context]);
  useEffect(() => {
    if (!registerRef) return;
    const capture: NativeArtworkRaster = async (id) => {
      const live = latest.current;
      const artwork = (live.filteredArtworksRef?.current ?? live.filteredArtworks).find(
        (a) => a.id === id,
      );
      const layers = live.layersRef?.current[id],
        formGroups = live.formGroupsRef?.current[id];
      if (!artwork || !layers || !formGroups || !live.templatesRef?.current[id])
        throw Error("Artwork preview not ready");
      return createArtworkCanvas({ artwork, layers, formGroups });
    };
    registerRef.current = capture;
    return () => {
      if (registerRef.current === capture) registerRef.current = null;
    };
  }, [registerRef]);
  return null;
}
