import { IArtworkCategory, IBasicArtwork } from "@pod/types/artwork";
import { Page } from "@pod/utils/request";
import { create } from "zustand";

interface ArtworkTableStore {
  tableData?: Page<IBasicArtwork>;
  queryParams: Record<string, unknown>;
  categoryTree: IArtworkCategory[];
  scrollOffset: number;

  setTableData: (tableData: Page<IBasicArtwork>) => void;
  setQueryParams: (queryParams: Record<string, unknown>) => void;
  setCategoryTree: (categoryTree: IArtworkCategory[]) => void;
  setScrollOffset: (scrollOffset: number) => void;
}

export const useArtworkTableStore = create<ArtworkTableStore>((set) => ({
  tableData: undefined,
  queryParams: {
    page: 1,
    limit: 12,
  },
  categoryTree: [],
  scrollOffset: 0,

  setTableData(tableData) {
    set({
      tableData,
    });
  },
  setQueryParams(queryParams: Record<string, unknown>) {
    set({
      queryParams,
    });
  },
  setCategoryTree(categoryTree) {
    set({
      categoryTree,
    });
  },
  setScrollOffset(scrollOffset: number) {
    set({
      scrollOffset,
    });
  },
}));
