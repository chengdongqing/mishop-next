"use client";
import { useArtworkEngine } from "@/contexts/artwork-engine";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
} from "react";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { cloneDeep } from "lodash";
import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
export type NativeArtworkRaster = ((
  artworkId: number,
) => Promise<HTMLCanvasElement | OffscreenCanvas>) & {
  snapshot?: (
    ids: readonly number[],
  ) => (artworkId: number) => Promise<HTMLCanvasElement | OffscreenCanvas>;
};
export const NativeArtworkRasterContext =
  createContext<MutableRefObject<NativeArtworkRaster | null> | null>(null);
/** Capture the actual native form/condition engine's current artwork. Reuses
 * selected render engine with embedded assets, never a screenshot. */
export default function NativeArtworkRasterBridge() {
  const registerRef = useContext(NativeArtworkRasterContext);
  const context = useFrontContext();
  const engine = useArtworkEngine();
  const latest = useRef({ context, engine });
  useLayoutEffect(() => {
    latest.current = { context, engine };
  }, [context, engine]);
  useEffect(() => {
    if (!registerRef) return;
    const read = (id: number) => {
      const { context: live, engine } = latest.current;
      const artwork = (live.filteredArtworksRef?.current ?? live.filteredArtworks).find(
        (a) => a.id === id,
      );
      const layers = live.layersRef?.current[id],
        formGroups = live.formGroupsRef?.current[id];
      if (!artwork || !layers || !formGroups || !live.templatesRef?.current[id])
        throw Error("Artwork preview not ready");
      return {
        artwork,
        layers,
        formGroups,
        engine,
      };
    };
    const capture: NativeArtworkRaster = async (id) => createArtworkCanvas(read(id));
    capture.snapshot = (ids) => {
      const frozen = new Map(ids.map((id) => [id, cloneDeep(read(id))]));
      return async (id) => {
        const source = frozen.get(id);
        if (!source) throw Error("Artwork preview not ready");
        return createArtworkCanvas({ ...source, strictAssets: true });
      };
    };
    registerRef.current = capture;
    return () => {
      if (registerRef.current === capture) registerRef.current = null;
    };
  }, [registerRef]);
  return null;
}
