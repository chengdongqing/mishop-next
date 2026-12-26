import { useAdminT } from "@/i18n/admin/client";
import { Scaffold } from "@pod/components";
import { useTable } from "@pod/hooks/useTable";
import { fetchAdditionalCategories } from "@pod/services/additionalProduct";
import { PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { Button, Space, Typography } from "antd";
import ResourceWorkspace from "@pod/components/ResourceWorkspace";
import { useState } from "react";
import BasicInformation from "./basic-information";
import CategoryChildren from "./category-children";
import CategoryList from "./category-list";

export default function AdditionalProductsPage() {
  const t = useAdminT();
  const { loading, setParams, refresh, pagination, tableData } = useTable(
    fetchAdditionalCategories,
    {
      pageSize: 20,
      defaultParams: {
        orderType: "desc",
        orderBy: "id",
      },
    },
  );

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <Scaffold
      title={t("nativeLibrary.additionalProducts")}
      loading={loading}
      initialSkeleton="resources"
      initialLoading={loading && tableData === undefined}
      actions={
        <Space>
          <Button type={"text"} href={"https://doc.shoppaas.co/web/#/5/173"} target={"_blank"}>
            {t("nativeLibrary.help")} <QuestionCircleOutlined />
          </Button>

          <Button
            type={"primary"}
            size={"large"}
            onClick={() => {
              setSelectedId(null);
              setCreating(true);
            }}
          >
            <PlusOutlined /> {t("nativeLibrary.createCategory")}
          </Button>
        </Space>
      }
    >
      <ResourceWorkspace>
        <CategoryList
          categories={tableData?.rows || []}
          selectedId={selectedId}
          pagination={pagination}
          onSearch={(keyword) => {
            setParams({
              name: keyword,
            });
          }}
          onSelect={(id) => {
            setSelectedId(id);

            if (!id) {
              setCreating(false);
            }
          }}
          onChange={refresh}
        />
        {selectedId || creating ? (
          <CategoryEditor
            id={selectedId}
            onChange={(id) => {
              refresh();

              if (id !== selectedId) {
                setSelectedId(id);
              }
            }}
          />
        ) : (
          <div data-resource-pane="empty">
            <Space wrap>
              <Typography.Text type={"secondary"}>
                {t("nativeLibrary.createCategoryHelp")}
              </Typography.Text>
              <Button
                ghost
                type={"primary"}
                onClick={() => {
                  setCreating(true);
                }}
              >
                {t("nativeLibrary.createCategory")}
              </Button>
            </Space>
          </div>
        )}
      </ResourceWorkspace>
    </Scaffold>
  );
}

function CategoryEditor({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return (
    <>
      <div data-resource-pane="details">
        <BasicInformation id={id} onChange={onChange} />
      </div>
      <div data-resource-pane="assets">
        <CategoryChildren categoryId={id} />
      </div>
    </>
  );
}
