import { useAdminT } from "@/i18n/admin/client";
import { Scaffold } from "@pod/components";
import { fetchFontCategories } from "@pod/services/font";
import { PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Button, Flex, Space, Typography } from "antd";
import { useState } from "react";
import BasicInformation from "./basic-information";
import CategoryChildren from "./category-children";
import CategoryList from "./category-list";

export default function FontsPage() {
  const t = useAdminT();
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(async () => {
    return (await fetchFontCategories()).data?.rows;
  });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <Scaffold
      title={t("nativeLibrary.fontCategories")}
      loading={loading}
      initialSkeleton="resources"
      initialLoading={loading && categories === undefined}
      actions={
        <Space>
          <Button type={"text"} href={"https://doc.shoppaas.co/web/#/5/176"} target={"_blank"}>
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
      <Flex gap={"30px"} style={{ height: "calc(100vh - 220px)" }}>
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
          <div className={"flex h-[300px] flex-2 justify-center align-middle"}>
            <Space>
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
      </Flex>
    </Scaffold>
  );
}

function CategoryEditor({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return (
    <>
      <BasicInformation id={id} onChange={onChange} />
      <div className={"flex-1 overflow-hidden"}>
        <CategoryChildren categoryId={id} />
      </div>
    </>
  );
}
