import { Page, PageRequest } from "@pod/utils/request";
import { useMemo } from "react";

export function usePagination<T, Req extends PageRequest, Res extends Page<T>>(
  req: Req,
  res: Res,
  onChange: (req: PageRequest) => void,
) {
  return useMemo(() => {
    return {
      current: req.page,
      onChange(current: number, pageSize: number) {
        onChange({
          page: current,
          limit: pageSize,
        });
      },
      showSizeChanger: true,
      total: res.total,
      pageSize: req.limit,
      pageSizeOptions: [12, 24, 36, 48],
      showTotal: (total: number) => `共${total}条数据`,
    };
  }, [req, res]);
}
