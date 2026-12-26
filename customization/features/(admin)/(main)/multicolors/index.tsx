import { useAdminT } from "@/i18n/admin/client";
import { Scaffold } from "@pod/components";
import { fetchMulticolorCategories } from "@pod/services/multicolor";
import { PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Button, Space, Typography } from "antd";
import ResourceWorkspace from "@pod/components/ResourceWorkspace";
import { useState } from "react";
import BasicInformation from "./basic-information";
import CategoryChildren from "./category-children";
import CategoryList from "./category-list";

export default function MultiColorsPage() {
  const t = useAdminT();
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(async () => {
    return (await fetchMulticolorCategories()).data?.rows;
  });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <Scaffold
      title={t("nativeLibrary.multicolorCategories")}
      loading={loading}
      initialSkeleton="resources"
      initialLoading={loading && categories === undefined}
      actions={
        <Space>
          <Button type={"text"} href={"https://doc.shoppaas.co/web/#/5/237"} target={"_blank"}>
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
          categories={categories || []}
          onChange={refresh}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);

            if (!id) {
              setCreating(false);
            }
          }}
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
