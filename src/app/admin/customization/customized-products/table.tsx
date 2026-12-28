"use client";
import { AdminRefreshButton, AdminCollectionAction } from "@/components/admin/collection-controls";
import { useRouteLoading, RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import Pagination from "@/components/ui/pagination";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import AdminMoreActions from "@/components/admin/more-actions";
import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import { useAdminT } from "@/i18n/admin/client";
import { localizeBindingError } from "@/i18n/admin/binding-errors";
import type { CustomizationListStatus } from "@/modules/customization/product-binding-read";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, Space, Table, Tag, Switch, App, type TableColumnsType } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import {
  CloudArrowUpIcon,
  TrashIcon,
  PencilSquareIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";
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
function BindingList({
  loading = false,
  items,
  total,
  pageSize,
  page,
  query,
  editable,
  publishable = false,
  checkoutTesting = null,
  mode = "configured",
  status = "all",
}: {
  loading?: boolean;
  items: Item[];
  total: number;
  pageSize: number;
  page: number;
  query: string;
  editable: boolean;
  publishable?: boolean;
  checkoutTesting?: "manual" | "local_development" | "isolated_fixture" | null;
  mode?: "configured" | "available";
  status?: CustomizationListStatus;
}) {
  const t = useAdminT(),
    locale = useLocale(),
    router = useRouter();
  const { modal, message } = App.useApp();
  const navigation = useRouteLoading();
  const busy = loading || navigation?.pending;
  const [pending, start] = useTransition();
  const [changing, setChanging] = useState<number>();
  const selecting = mode === "available";
  const listRoute = selecting ? route + "/new" : route;
  const listHref = (next: number, q: string, state = status) =>
    listRoute +
    "?" +
    new URLSearchParams({
      page: String(next),
      q,
      ...(selecting ? {} : { status: state }),
    }).toString();
  const go = (next: number, q: string, state = status) =>
    navigation?.start(() => router.push(listHref(next, q, state), { scroll: false }));
  const editUrl = (id: number) => route + "/" + id;
  const productUrl = (id: number) => "/products/" + id + "/buy";
  function changePublication(item: Item, publish: boolean) {
    modal.confirm({
      title: t(publish ? "binding.confirmPublish" : "binding.confirmUnpublish"),
      content: t(
        publish
          ? checkoutTesting === "manual"
            ? "binding.confirmInfoManual"
            : checkoutTesting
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
          <Link className="truncate" href={editUrl(item.id)} scroll={false}>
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
      fixed: "end",
      align: "right",
      width: selecting ? 120 : 156,
      render: (_, item) =>
        selecting ? (
          <Link href={editUrl(item.id)}>{t("binding.selectProduct")}</Link>
        ) : (
          <AdminRowActions>
            <AdminRowAction
              label={t(editable ? "common.edit" : "binding.configure")}
              href={editUrl(item.id)}
              icon={<PencilSquareIcon className="size-[18px] shrink-0" aria-hidden="true" />}
            />
            {publishable && item.previewState === "stale" && item.enabled && (
              <AdminRowAction
                label={t("binding.publish")}
                icon={<CloudArrowUpIcon className="size-[18px] shrink-0" aria-hidden="true" />}
                loading={changing === item.id}
                disabled={changing !== undefined}
                onClick={() => changePublication(item, true)}
              />
            )}
            {item.enabled && (
              <AdminRowAction
                label={t("catalog.storePreview")}
                href={productUrl(item.id)}
                target="_blank"
                rel="noreferrer"
                icon={<EyeIcon className="size-[18px] shrink-0" aria-hidden="true" />}
              />
            )}
            {editable && (
              <AdminMoreActions
                items={[
                  {
                    key: "delete",
                    danger: true,
                    icon: <TrashIcon className="size-4 shrink-0" aria-hidden="true" />,
                    label: t("common.delete"),
                    disabled: changing !== undefined || pending,
                    onClick: () => removeConfiguration(item),
                  },
                ]}
              />
            )}
          </AdminRowActions>
        ),
    },
  ];
  return (
    <Scaffold
      title={t(selecting ? "binding.chooseExistingProduct" : "nav.customizedProducts")}
      description={t(selecting ? "binding.chooseProductInfo" : "binding.overview")}
      actions={
        <Space wrap>
          {selecting && <Button href={route}>{t("binding.back")}</Button>}
          {!selecting && editable && <AdminCollectionAction kind="create" href={route + "/new"} />}
        </Space>
      }
      cardWrap={false}
    >
      <div
        data-pod-campaign-list
        data-admin-collection-surface
        className={campaignListSurfaceClass}
      >
        <div data-admin-collection-toolbar>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminSubmitSearch
              aria-label={t("binding.searchProduct")}
              key={query}
              defaultValue={query}
              disabled={loading}
              onSearch={(q) => go(1, q)}
              allowClear
              placeholder={t("binding.searchName")}
              className={`admin-search-control ${campaignSearchClass}`}
            />
            <AdminRefreshButton
              loading={busy}
              onRefresh={() => navigation?.start(() => router.refresh())}
            />
          </div>
          {!selecting && (
            <div className="mt-3 overflow-x-auto pb-1">
              <RouteSegmentedControl
                label={t("common.status")}
                value={status}
                className="max-w-none!"
                options={(
                  [
                    { value: "all", label: t("binding.all") },
                    { value: "published", label: t("binding.publishedShort") },
                    { value: "unpublished", label: t("binding.unpublishedShort") },
                    { value: "updateRequired", label: t("binding.stale") },
                  ] satisfies { value: CustomizationListStatus; label: string }[]
                ).map((option) => ({
                  ...option,
                  href: listHref(1, query, option.value),
                }))}
              />
            </div>
          )}
        </div>
        <div data-admin-collection-view="list" aria-busy={busy || undefined}>
          <Table
            rowKey="id"
            columns={columns}
            dataSource={busy ? [] : items}
            scroll={{ x: selecting ? 600 : 830 }}
            locale={{
              emptyText: busy ? (
                <div aria-hidden="true">
                  {Array.from({ length: Math.min(items.length || 6, 10) }, (_, index) => (
                    <div
                      key={index}
                      className="flex h-[109px] items-center gap-5 border-b border-[var(--pod-admin-border)]"
                    >
                      <span className="size-[76px] shrink-0 rounded-lg bg-neutral-100 motion-safe:animate-pulse" />
                      {columns.slice(1).map((col) => (
                        <span
                          key={String(col.key)}
                          className="h-4 flex-1 rounded bg-neutral-100 motion-safe:animate-pulse"
                        />
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                t(selecting ? "binding.noAvailable" : "binding.noConfigured")
              ),
            }}
            pagination={false}
          />
        </div>
        {!loading && (
          <div className="mt-5 flex justify-end border-t border-[var(--glass-border)] pt-4">
            <Pagination
              compact
              showTotal
              current={page}
              pageSize={pageSize}
              total={total}
              onChange={(next) => go(next, query)}
            />
          </div>
        )}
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
      title={t("binding.schema")}
      description={t("binding.schemaInfo")}
    />
  );
}
export default function ProductBindingTable(props: React.ComponentProps<typeof BindingList>) {
  return (
    <RouteLoadingScope>
      <BindingList {...props} />
    </RouteLoadingScope>
  );
}
