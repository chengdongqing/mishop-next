"use client";

import { useState, type ComponentProps, type ComponentType, type PropsWithChildren } from "react";
import { Button, Space, Typography } from "antd";
import { PlusOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { useAdminT } from "@/i18n/admin/client";
import type { AdminKey } from "@/i18n/admin/messages";
import { Scaffold } from "../Scaffold/Scaffold";
import { ManagedResourceCategoryList } from "../ResourceCategoryList";
import styles from "./styles.module.css";

/** Resource categories, basic settings, and assets share a bounded workspace. */
export default function ResourceWorkspace({ children }: PropsWithChildren) {
  return (
    <div className="@container min-w-0 max-w-full" data-resource-workspace>
      <div className={`grid min-w-0 ${styles.grid}`}>{children}</div>
    </div>
  );
}

type ListProps = ComponentProps<typeof ManagedResourceCategoryList>;
type ManagedWorkspaceProps = Pick<ListProps, "cloneCategory" | "deleteCategory" | "onChange"> & {
  titleKey: AdminKey;
  helpUrl: string;
  loading: boolean;
  categories: ListProps["categories"] | undefined;
  BasicInformation: ComponentType<{ id: number | null; onChange(id: number): void }>;
  CategoryChildren: ComponentType<{ categoryId: number | null }>;
} & (
    | {
        pagination: NonNullable<ListProps["pagination"]>;
        onSearch: NonNullable<ListProps["onSearch"]>;
      }
    | { pagination?: undefined; onSearch?: undefined }
  );

export function ManagedResourceWorkspace({
  titleKey,
  helpUrl,
  loading,
  categories,
  BasicInformation,
  CategoryChildren,
  ...list
}: ManagedWorkspaceProps) {
  const t = useAdminT();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  function createCategory() {
    setSelectedId(null);
    setCreating(true);
  }

  return (
    <Scaffold
      title={t(titleKey)}
      loading={loading}
      initialSkeleton="resources"
      initialLoading={loading && categories === undefined}
      actions={
        <Space>
          <Button type="text" href={helpUrl} target="_blank">
            {t("nativeLibrary.help")} <QuestionCircleOutlined />
          </Button>
          <Button type="primary" size="large" onClick={createCategory}>
            <PlusOutlined /> {t("nativeLibrary.createCategory")}
          </Button>
        </Space>
      }
    >
      <ResourceWorkspace>
        <ManagedResourceCategoryList
          {...list}
          categories={categories ?? []}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            if (id === null) setCreating(false);
          }}
        />
        {selectedId || creating ? (
          <>
            <div data-resource-pane="details">
              <BasicInformation
                id={selectedId}
                onChange={(id) => {
                  list.onChange();
                  setSelectedId(id);
                }}
              />
            </div>
            <div data-resource-pane="assets">
              <CategoryChildren categoryId={selectedId} />
            </div>
          </>
        ) : (
          <div data-resource-pane="empty">
            <Space wrap>
              <Typography.Text type="secondary">
                {t("nativeLibrary.createCategoryHelp")}
              </Typography.Text>
              <Button ghost type="primary" onClick={createCategory}>
                {t("nativeLibrary.createCategory")}
              </Button>
            </Space>
          </div>
        )}
      </ResourceWorkspace>
    </Scaffold>
  );
}
