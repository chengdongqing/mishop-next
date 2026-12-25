"use client";
import { useAdminT } from "@/i18n/admin/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Card,
  Input,
  Space,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from "antd";
import { PlusIcon, ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
type Item = {
  id: number;
  name: string;
  enabled: boolean;
  revision: number;
  designCount: number;
  previewState: "draft" | "published" | "stale";
};
const route = "/admin/customization/customized-products";
export default function ProductBindingTable({
  items,
  total,
  pageSize,
  page,
  query,
  editable,
  mode = "configured",
}: {
  items: Item[];
  total: number;
  pageSize: number;
  page: number;
  query: string;
  editable: boolean;
  mode?: "configured" | "available";
}) {
  const t = useAdminT();
  const router = useRouter();
  const [search, setSearch] = useState(query);
  const selecting = mode === "available";
  const listRoute = selecting ? route + "/new" : route;
  const go = (next: number, q: string) =>
    router.push(listRoute + "?" + new URLSearchParams({ page: String(next), q }).toString());
  const columns: TableColumnsType<Item> = [
    {
      title: t("binding.product"),
      dataIndex: "name",
      key: "name",
      render: (name: string, item) => <Link href={route + "/" + item.id}>{name}</Link>,
    },
    {
      title: t("binding.storeStatus"),
      key: "enabled",
      render: (_, item) => (
        <Tag color={item.enabled ? "success" : "default"}>
          {item.enabled ? t("binding.publishedStore") : t("binding.unpublishedStore")}
        </Tag>
      ),
    },
    {
      title: t("binding.designs"),
      key: "designs",
      render: (_, item) => (
        <Tag color={item.designCount ? "orange" : "default"}>
          {item.designCount
            ? t("binding.count", { n: item.designCount })
            : t("binding.unconfigured")}
        </Tag>
      ),
    },
    {
      title: t("binding.preview"),
      key: "previewState",
      render: (_, item) => (
        <Tag
          color={
            item.previewState === "published"
              ? "success"
              : item.previewState === "stale"
                ? "warning"
                : "default"
          }
        >
          {item.previewState === "published"
            ? t("binding.publishedShort")
            : item.previewState === "stale"
              ? t("binding.stale")
              : t("binding.draftShort")}
        </Tag>
      ),
    },
    {
      title: t("common.actions"),
      key: "edit",
      render: (_, item) => (
        <Link href={route + "/" + item.id}>
          {t(selecting ? "binding.selectProduct" : "binding.configure")}
        </Link>
      ),
    },
  ];
  return (
    <section className="space-y-5 min-w-0">
      <Card className="admin-page-hero">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {selecting && (
              <Link className="mb-3 inline-flex items-center gap-2" href={route}>
                <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
                {t("nav.customizedProducts")}
              </Link>
            )}
            <Typography.Title level={3}>
              {t(selecting ? "binding.chooseExistingProduct" : "nav.customizedProducts")}
            </Typography.Title>
            <Typography.Paragraph type="secondary">
              {t(selecting ? "binding.chooseProductInfo" : "binding.overview")}
            </Typography.Paragraph>
            {!selecting && <Link href="/admin/customization/artworks">{t("binding.library")}</Link>}
          </div>
          {!selecting && editable && (
            <Button
              type="primary"
              size="large"
              icon={<PlusIcon className="size-4" />}
              href={route + "/new"}
            >
              {t("binding.addProduct")}
            </Button>
          )}
        </div>
      </Card>
      <Card>
        <Space direction="vertical" style={{ width: "100%" }}>
          <Input.Search
            aria-label={t("binding.searchProduct")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onSearch={(value) => go(1, value)}
            allowClear
            placeholder={t("binding.searchName")}
          />
          <Table
            rowKey="id"
            columns={
              selecting
                ? columns.filter(
                    (column) => column.key !== "designs" && column.key !== "previewState",
                  )
                : columns
            }
            locale={{ emptyText: t(selecting ? "binding.noAvailable" : "binding.noConfigured") }}
            dataSource={items}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: false,
              onChange: (next) => go(next, query),
            }}
            scroll={{ x: 660 }}
          />
        </Space>
      </Card>
      {!selecting && <Tag color="orange">{t("binding.checkoutDisabled")}</Tag>}
    </section>
  );
}
export function CustomizationSchemaNotice() {
  const t = useAdminT();
  return (
    <Alert
      type="warning"
      showIcon
      message={t("binding.schema")}
      description={t("binding.schemaInfo")}
    />
  );
}
