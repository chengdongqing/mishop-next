import { IPerspectiveTransform } from "@pod/types/campaign";
import { BoundingRect, Position } from "@pod/types/common";
import { create } from "zustand";

interface CachedLayerStore {
  cachedRect: BoundingRect | null;
  setCachedRect: (cachedRect: BoundingRect | null) => void;
  updateRect: (cachedRect: Partial<BoundingRect>) => void;

  cachedMask: Position | null;
  setCachedMask: (cachedMask: Position | null) => void;
  updateMask: (cachedMask: Partial<Position>) => void;

  cachedPerspective: IPerspectiveTransform | null;
  setCachedPerspective: (cachedPerspective: IPerspectiveTransform | null) => void;
  updatePerspective: (cachedPerspective: Partial<IPerspectiveTransform>) => void;
}

export const useCachedLayerStore = create<CachedLayerStore>((set) => ({
  cachedRect: null,
  setCachedRect(cachedRect) {
    set({
      cachedRect,
    });
  },
  updateRect(cachedRect) {
    set((state) => {
      return {
        cachedRect:
          state.cachedRect && cachedRect
            ? {
                ...state.cachedRect,
                ...cachedRect,
              }
            : null,
      };
    });
  },

  cachedMask: null,
  setCachedMask(cachedMask) {
    set({
      cachedMask,
    });
  },
  updateMask(cachedMask) {
    set((state) => {
      return {
        cachedMask:
          state.cachedMask && cachedMask
            ? {
                ...state.cachedMask,
                ...cachedMask,
              }
            : null,
      };
    });
  },

  cachedPerspective: null,
  setCachedPerspective(cachedPerspective) {
    set({
      cachedPerspective,
    });
  },
  updatePerspective(cachedPerspective) {
    set((state) => {
      return {
        cachedPerspective:
          state.cachedPerspective && cachedPerspective
            ? {
                ...state.cachedPerspective,
                ...cachedPerspective,
              }
            : null,
      };
    });
  },
}));
