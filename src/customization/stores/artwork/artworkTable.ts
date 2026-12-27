import { IBasicArtwork } from "@pod/types/artwork";
import { Page } from "@pod/utils/request";
import { create } from "zustand";

interface ArtworkTableStore {
  tableData?: Page<IBasicArtwork>;
  queryParams: Record<string, unknown>;
  scrollOffset: number;

  setTableData: (tableData: Page<IBasicArtwork>) => void;
  setQueryParams: (queryParams: Record<string, unknown>) => void;
  setScrollOffset: (scrollOffset: number) => void;
}

export const useArtworkTableStore = create<ArtworkTableStore>((set) => ({
  tableData: undefined,
  queryParams: {
    page: 1,
    limit: 12,
  },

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

  setScrollOffset(scrollOffset: number) {
    set({
      scrollOffset,
    });
  },
}));
