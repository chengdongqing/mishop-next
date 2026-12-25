import { IListCampaign } from "@pod/types/campaign";
import { Page } from "@pod/utils/request";
import { create } from "zustand";

interface CampaignTableStore {
  tableData?: Page<IListCampaign>;
  queryParams: Record<string, unknown>;
  scrollOffset: number;

  setTableData: (tableData: Page<IListCampaign>) => void;
  setQueryParams: (queryParams: Record<string, unknown>) => void;
  setScrollOffset: (scrollOffset: number) => void;
}

export const useCampaignTableStore = create<CampaignTableStore>((set) => ({
  tableData: undefined,
  queryParams: {
    page: 1,
    limit: 10,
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
