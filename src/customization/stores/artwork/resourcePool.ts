import { IResourceCategory } from "@pod/types/resource";
import { create } from "zustand";

interface ResourcePoolStore {
  categoryTree: IResourceCategory[];

  setCategoryTree(setStateAction: (categoryTree: IResourceCategory[]) => IResourceCategory[]): void;

  groupCategoryTree: IResourceCategory[];

  setGroupCategoryTree(
    setStateAction: (groupCategoryTree: IResourceCategory[]) => IResourceCategory[],
  ): void;
}

export const useResourcePoolStore = create<ResourcePoolStore>((set, get) => ({
  categoryTree: [],
  setCategoryTree(setStateAction: (categoryTree: IResourceCategory[]) => IResourceCategory[]) {
    const categoryTree = setStateAction(get().categoryTree);
    set({
      categoryTree,
    });
  },

  groupCategoryTree: [],
  setGroupCategoryTree(
    setStateAction: (groupCategoryTree: IResourceCategory[]) => IResourceCategory[],
  ) {
    const groupCategoryTree = setStateAction(get().groupCategoryTree);
    set({
      groupCategoryTree,
    });
  },
}));
