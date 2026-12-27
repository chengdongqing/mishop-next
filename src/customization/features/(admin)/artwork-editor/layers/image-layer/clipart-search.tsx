import Pagination from "@/components/ui/pagination";
import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useTable } from "@pod/hooks/useTable";
import { fetchClipartCategoryTreeLazy } from "@pod/services/clipart";
import { IResourceCategory } from "@pod/types/resource";
import { SearchOutlined } from "@ant-design/icons";
import { ConfigProvider, Input, List, Modal, Spin, Tooltip } from "antd";

export default function ClipartSearch({
  open,
  onCancel,
  onSelect,
}: {
  open?: boolean;
  onCancel: () => void;
  onSelect: (category: IResourceCategory) => void;
}) {
  const editorT = useEditorT();

  const { pagination, tableData, loading, setParams } = useTable((request) =>
    fetchClipartCategoryTreeLazy(null, request),
  );

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#be4900",
        },
      }}
    >
      <Modal
        open={open}
        width={546}
        title={editorT("剪贴画类别")}
        onCancel={onCancel}
        maskClosable={false}
        footer={null}
      >
        <Spin spinning={loading}>
          <Input
            allowClear
            size={"large"}
            className={"admin-search-control mt-6"}
            prefix={<AdminSearchGlyph classic={<SearchOutlined />} />}
            placeholder={editorT("请输入类别名称")}
            onChange={(e) => {
              setParams({
                keyword: e.target.value,
              });
            }}
          />
          <List
            bordered
            className={"!mt-6"}
            style={{ maxHeight: "60vh", overflowY: "auto" }}
            dataSource={tableData?.rows}
            pagination={false}
            renderItem={(category) => (
              <List.Item
                className={"cursor-pointer font-[500] duration-200 hover:bg-[rgba(0,0,0,0.05)]"}
                onClick={() => onSelect(category)}
              >
                <Tooltip title={category.name}>
                  <span className={"text-ellipsis"}>{category.name}</span>
                </Tooltip>
              </List.Item>
            )}
          />
          <Pagination compact {...pagination} showTotal={false} />
        </Spin>
      </Modal>
    </ConfigProvider>
  );
}
