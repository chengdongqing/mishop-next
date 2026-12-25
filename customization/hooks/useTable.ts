import { ApiResponse, Page, PageRequest } from "@pod/utils/request";
import { useRequest, useUpdateEffect } from "ahooks";
import { useMemo } from "react";
import { useSetState } from "./useSetState";

export type ParamsType = Record<string, unknown> & Partial<PageRequest>;

interface TableOptions<T> {
  manual?: boolean;
  defaultParams?: ParamsType;
  pageSize?: number;
  defaultTableData?: Page<T>;

  onSuccess?(data: Page<T>): void;
}

export function useTable<T>(
  service: (params: PageRequest) => Promise<ApiResponse<Page<T>>>,
  {
    manual = false,
    defaultParams = {},
    pageSize = 10,
    onSuccess,
    defaultTableData,
  }: TableOptions<T> = {},
) {
  const [params, setParams] = useSetState<ParamsType>({
    limit: pageSize,
    ...defaultParams,
  });

  const {
    data: tableData = defaultTableData,
    loading,
    run: fetchData,
    refresh,
  } = useRequest(async () => (await service(params)).data, {
    manual,
    debounceWait: 500,
    debounceLeading: true,
    onSuccess: (data) => {
      if (data) onSuccess?.(data);
    },
  });

  useUpdateEffect(() => {
    fetchData();
  }, [params]);

  const pagination = useMemo(() => {
    return {
      current: params.page,
      onChange(current: number, pageSize: number) {
        setParams({
          page: current,
          limit: pageSize,
        });
      },
      showSizeChanger: true,
      pageSize: params.limit,
      total: tableData?.total,
      showTotal: (total: number) => `共${total}条数据`,
    };
  }, [tableData]);

  return {
    tableData,
    loading,
    fetchData,
    refresh,
    params,
    setParams(params: ParamsType) {
      setParams({ ...params, page: 1 });
    },
    pagination,
  };
}
