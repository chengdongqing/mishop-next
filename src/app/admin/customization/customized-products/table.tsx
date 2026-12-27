"use client";
import Pagination from "@/components/ui/pagination";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { localizeBindingError } from "@/i18n/admin/binding-errors";
import type { CustomizationListStatus } from "@/modules/customization/product-binding-read";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Space,
  Table,
  Tag,
  Tabs,
  Tooltip,
  Switch,
  App,
  Dropdown,
  type TableColumnsType,
} from "antd";
import {
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  LinkOutlined,
  PictureOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useState, useTransition } from "react";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import {
  deleteProductCustomization,
  publishProductCustomization,
} from "@/services/customization-bindings";
import { useLocale } from "next-intl";
import { campaignListSurfaceClass, campaignSearchClass } from "./list-layout";
type Item = {
  id: number;
  name: string;
  productName?: string;
  enabled: boolean;
  revision: number;
  designCount: number;
  previewState: "draft" | "published" | "stale";
  images?: string[];
  updatedAt?: string | null;
};
const route = "/admin/customization/customized-products";
function CampaignThumbnail({ url }: { url?: string }) {
  const t = useAdminT();
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      onError={() => setFailed(true)}
      loading="lazy"
      className="size-[76px] rounded-[var(--pod-admin-radius)] border border-[var(--pod-admin-border)] bg-[#fff] object-contain"
    />
  ) : (
    <span
      className="inline-flex size-[76px] flex-col items-center justify-center gap-[6px] rounded-[var(--pod-admin-radius)] border border-[var(--pod-admin-border)] bg-[var(--pod-admin-subtle)] text-center text-[20px]! text-[var(--pod-admin-muted)]"
      role="img"
      aria-label={t("binding.imageUnavailable")}
    >
      <PictureOutlined aria-hidden="true" className="text-[12px]" />
      <small className="text-[10px]">{t("binding.imageUnavailable")}</small>
    </span>
  );
}
export default function ProductBindingTable({
  items,
  total,
  pageSize,
  page,
  query,
  editable,
  publishable = false,
  checkoutTesting = false,
  mode = "configured",
  status = "all",
}: {
  items: Item[];
  total: number;
  pageSize: number;
  page: number;
  query: string;
  editable: boolean;
  publishable?: boolean;
  checkoutTesting?: boolean;
  mode?: "configured" | "available";
  status?: CustomizationListStatus;
}) {
  const t = useAdminT(),
    locale = useLocale(),
    router = useRouter();
  const { modal, message } = App.useApp();
  const [search, setSearch] = useState(query);
  const [pending, start] = useTransition();
  const [changing, setChanging] = useState<number>();
  const selecting = mode === "available";
  const listRoute = selecting ? route + "/new" : route;
  const go = (next: number, q: string, state = status) =>
    router.push(
      listRoute +
        "?" +
        new URLSearchParams({
          page: String(next),
          q,
          ...(selecting ? {} : { status: state }),
        }).toString(),
    );
  const editUrl = (id: number) => route + "/" + id;
  const productUrl = (id: number) => "/products/" + id + "/buy";
  function changePublication(item: Item, publish: boolean) {
    modal.confirm({
      title: t(publish ? "binding.confirmPublish" : "binding.confirmUnpublish"),
      content: t(
        publish
          ? checkoutTesting
            ? "binding.confirmInfoLocal"
            : "binding.confirmInfo"
          : "binding.unpublishInfo",
      ),
      onOk: async () => {
        setChanging(item.id);
        try {
          const result = await publishProductCustomization(item.id, item.revision, publish);
          if (!result.ok) {
            message.error(localizeBindingError(locale, result.message));
            return;
          }
          message.success(t(publish ? "binding.published" : "binding.unpublished"));
          start(() => router.refresh());
        } finally {
          setChanging(undefined);
        }
      },
    });
  }
  function removeConfiguration(item: Item) {
    if (!editable || changing !== undefined) return;
    if (item.previewState !== "draft") {
      message.warning(t("binding.deletePublishedFirst"));
      return;
    }
    modal.confirm({
      title: t("binding.confirmDeleteConfiguration"),
      content: t("binding.deleteConfigurationInfo", { name: item.name }),
      okText: t("common.delete"),
      okButtonProps: { danger: true },
      onOk: async () => {
        setChanging(item.id);
        try {
          const result = await deleteProductCustomization(item.id, item.revision);
          if (!result.ok) {
            message.error(localizeBindingError(locale, result.message));
            return;
          }
          message.success(t("binding.configurationDeleted"));
          start(() => {
            if (items.length === 1 && page > 1) go(page - 1, query);
            else router.refresh();
          });
        } finally {
          setChanging(undefined);
        }
      },
    });
  }
  const columns: TableColumnsType<Item> = [
    {
      title: t("binding.campaignImages"),
      key: "images",
      width: 190,
      render: (_, item) => (
        <Space>
          {item.images?.length ? (
            item.images
              .slice(0, 2)
              .map((url, i) => <CampaignThumbnail key={url + ":" + i} url={url} />)
          ) : (
            <CampaignThumbnail key="empty" />
          )}
          {!!item.images && item.images.length > 2 && (
            <span className="text-[12px] text-[var(--pod-admin-muted)]">
              +{item.images.length - 2}
            </span>
          )}
        </Space>
      ),
    },
    {
      title: t("binding.campaignName"),
      key: "name",
      align: "center",
      ellipsis: true,
      render: (_, item) => (
        <div className="grid min-w-0 gap-[3px]">
          <Link className="truncate" href={editUrl(item.id)}>
            {item.name}
          </Link>
          {item.productName && item.productName !== item.name && (
            <small className="truncate text-[var(--pod-admin-muted)]" title={item.productName}>
              {item.productName}
            </small>
          )}
        </div>
      ),
    },
    ...(selecting
      ? [
          {
            title: t("binding.storeStatus"),
            key: "enabled",
            align: "center" as const,
            render: (_: unknown, item: Item) => (
              <Tag color={item.enabled ? "success" : "default"}>
                {t(item.enabled ? "binding.publishedStore" : "binding.unpublishedStore")}
              </Tag>
            ),
          },
        ]
      : [
          {
            title: t("binding.updateStatus"),
            key: "update",
            align: "center" as const,
            width: 120,
            render: (_: unknown, item: Item) =>
              item.previewState === "draft" ? (
                "—"
              ) : (
                <Tag color={item.previewState === "stale" ? "warning" : "success"}>
                  {t(item.previewState === "stale" ? "binding.stale" : "binding.updated")}
                </Tag>
              ),
          },
          {
            title: t("binding.updatedAt"),
            key: "updatedAt",
            align: "center" as const,
            width: 166,
            render: (_: unknown, item: Item) =>
              item.updatedAt ? (
                <time dateTime={item.updatedAt}>
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(item.updatedAt))}
                </time>
              ) : (
                "—"
              ),
          },
          {
            title: t("binding.publicationStatus"),
            key: "publication",
            align: "center" as const,
            width: 105,
            render: (_: unknown, item: Item) => (
              <Switch
                aria-label={item.name + " " + t("binding.publicationStatus")}
                checked={item.previewState !== "draft"}
                loading={changing === item.id || pending}
                disabled={
                  !publishable ||
                  changing !== undefined ||
                  (!item.enabled && item.previewState === "draft")
                }
                onChange={(checked) => changePublication(item, checked)}
              />
            ),
          },
        ]),
    {
      title: t("common.actions"),
      key: "actions",
      align: "right",
      width: selecting ? 120 : 156,
      render: (_, item) =>
        selecting ? (
          <Link href={editUrl(item.id)}>{t("binding.selectProduct")}</Link>
        ) : (
          <Space
            size={4}
            className="[&_.ant-btn]:rounded-[var(--pod-admin-radius)]! [&_.ant-btn]:px-[8px]! [&_.ant-btn]:py-[4px]!"
          >
            <Tooltip title={t(editable ? "common.edit" : "binding.configure")}>
              <Button
                type="text"
                aria-label={t(editable ? "common.edit" : "binding.configure")}
                href={editUrl(item.id)}
                icon={<EditOutlined />}
              />
            </Tooltip>
            {publishable && item.previewState === "stale" && item.enabled && (
              <Tooltip title={t("binding.publish")}>
                <Button
                  type="text"
                  aria-label={t("binding.publish")}
                  icon={<CloudUploadOutlined />}
                  loading={changing === item.id}
                  disabled={changing !== undefined}
                  onClick={() => changePublication(item, true)}
                />
              </Tooltip>
            )}
            {item.enabled && (
              <Tooltip title={t("binding.viewProduct")}>
                <Button
                  type="text"
                  aria-label={t("binding.viewProduct")}
                  href={productUrl(item.id)}
                  target="_blank"
                  rel="noreferrer"
                  icon={<LinkOutlined />}
                />
              </Tooltip>
            )}
            {editable && (
              <Dropdown
                menu={{
                  items: [
                    {
                      key: "delete",
                      danger: true,
                      icon: <DeleteOutlined />,
                      label: t("common.delete"),
                      disabled: changing !== undefined || pending,
                      onClick: () => removeConfiguration(item),
                    },
                  ],
                }}
              >
                <Button
                  type="text"
                  aria-label={t("binding.moreActions")}
                  icon={<EllipsisOutlined />}
                />
              </Dropdown>
            )}
          </Space>
        ),
    },
  ];
  return (
    <Scaffold
      title={t(selecting ? "binding.chooseExistingProduct" : "nav.customizedProducts")}
      description={t(selecting ? "binding.chooseProductInfo" : "binding.overview")}
      actions={
        <Space wrap>
          {selecting ? (
            <Button href={route}>{t("binding.back")}</Button>
          ) : (
            <Button type="text" href="/admin/customization/artworks">
              {t("binding.library")}
            </Button>
          )}
          {!selecting && editable && (
            <Button type="primary" size="large" icon={<PlusOutlined />} href={route + "/new"}>
              {t("binding.addProduct")}
            </Button>
          )}
        </Space>
      }
      cardWrap={false}
    >
      {!selecting && (
        <Tabs
          type="card"
          className="[&_.ant-tabs-nav]:mb-0!"
          activeKey={status}
          items={[
            { key: "all", label: t("binding.all") },
            { key: "published", label: t("binding.publishedShort") },
            { key: "unpublished", label: t("binding.unpublishedShort") },
            { key: "updateRequired", label: t("binding.stale") },
          ]}
          onChange={(key) => go(1, query, key as CustomizationListStatus)}
        />
      )}
      <div className={campaignListSurfaceClass(selecting)}>
        <AdminSubmitSearch
          aria-label={t("binding.searchProduct")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onSearch={(q) => go(1, q)}
          size="large"
          allowClear
          placeholder={t("binding.searchName")}
          className={`admin-search-control ${campaignSearchClass}`}
        />
        <Table
          style={{ marginTop: 20 }}
          rowKey="id"
          columns={columns}
          dataSource={items}
          scroll={{ x: selecting ? 600 : 830 }}
          locale={{ emptyText: t(selecting ? "binding.noAvailable" : "binding.noConfigured") }}
          pagination={false}
        />
        <div className="mt-4">
          <Pagination
            compact
            showTotal
            current={page}
            pageSize={pageSize}
            total={total}
            onChange={(next) => go(next, query)}
          />
        </div>
      </div>
    </Scaffold>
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
