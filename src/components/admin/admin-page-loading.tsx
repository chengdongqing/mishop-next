"use client";

import { useAdminT } from "@/i18n/admin/client";
import type { AdminKey } from "@/i18n/admin/messages";
import AdminPageHeader from "./page-header";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import ResourceWorkspace, { CategoryHelp } from "@pod/components/ResourceWorkspace";
import { CategoryRowsLoading } from "@pod/components/ResourceCategoryList";
import { AdminSubmitSearch } from "./search-icon";
import { Button, Space } from "antd";
import { PlusOutlined, CloudUploadOutlined } from "@ant-design/icons";
import AdminSkeleton, { type AdminSkeletonVariant } from "./admin-skeleton";

/** Static route identity renders immediately while the data area is busy. */
export default function AdminPageLoading({
  title,
  description,

  variant,
  workspace = false,
}: {
  title: AdminKey;
  description?: AdminKey;

  variant: AdminSkeletonVariant | "resources";
  workspace?: boolean;
}) {
  const t = useAdminT();
  if (variant === "resources" || variant === "fonts") {
    const fonts = variant === "fonts";
    const search = (
      <AdminSubmitSearch
        disabled
        placeholder={t("nativeLibrary.enter")}
        style={fonts ? { width: "min(250px,100%)" } : undefined}
      />
    );
    return (
      <Scaffold
        title={t(title)}
        loading
        actions={
          <Button
            disabled
            size="large"
            type="primary"
            icon={fonts ? <CloudUploadOutlined /> : <PlusOutlined />}
          >
            {t(fonts ? "nativeLibrary.uploadFonts" : "nativeLibrary.createCategory")}
          </Button>
        }
      >
        {fonts ? (
          <Space orientation="vertical" size="large" style={{ width: "100%" }}>
            {search}
            <AdminSkeleton variant="fonts" contentOnly />
          </Space>
        ) : (
          <ResourceWorkspace>
            <div
              data-resource-pane="categories"
              className="min-h-0 min-w-0 border-e border-[var(--pod-admin-border)] pe-2"
            >
              {search}
              <CategoryRowsLoading />
            </div>
            <CategoryHelp />
          </ResourceWorkspace>
        )}
      </Scaffold>
    );
  }
  return (
    <div className="min-w-0 space-y-5">
      <AdminPageHeader
        variant={workspace ? "workspace" : "catalog"}
        title={t(title)}
        description={description ? t(description) : undefined}
      />
      <AdminSkeleton variant={variant} contentOnly />
    </div>
  );
}
