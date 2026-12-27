import { ActionData, Page, PageRequest } from "@pod/utils/request";
import { useRequest, useUpdateEffect } from "ahooks";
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
  service: (params: PageRequest) => Promise<ActionData<Page<T>>>,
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
    data: response,
    loading,
    run: fetchData,
    refresh,
  } = useRequest(
    async (query: ParamsType = params) => ({ query, data: (await service(query)).data }),
    {
      manual,
      debounceWait: 500,
      debounceLeading: true,
      onSuccess({ query, data }) {
        if (query !== params) return;
        const last = Math.max(1, Math.ceil(data.total / (query.limit ?? pageSize)));
        if (!data.rows.length && (query.page ?? 1) > last) {
          setParams({ page: last });
          return;
        }
        onSuccess?.(data);
      },
    },
  );
  const tableData = response?.data ?? defaultTableData;

  useUpdateEffect(() => {
    fetchData(params);
  }, [params]);

  const pagination = {
    current: params.page ?? 1,
    onChange(current: number, pageSize: number) {
      setParams({ page: current, limit: pageSize });
    },
    showSizeChanger: true,
    pageSize: params.limit,
    total: tableData?.total ?? 0,
    disabled: loading,
    showTotal: true,
  };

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
