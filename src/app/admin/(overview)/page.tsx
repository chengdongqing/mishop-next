import { LiveProducts } from "./product-panels";
import { Suspense } from "react";
import AdminPageHeader from "@/components/admin/page-header";
import { getAdminT } from "@/i18n/admin/server";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { redirect, forbidden } from "next/navigation";
import BehaviorPanel from "../behavior-panel";
import { BehaviorMetrics, BehaviorSummaryHeader } from "../behavior-panel-view";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readOrderOverview, readUserOverview } from "@/modules/admin/overview";

import { readOverviewClock } from "@/modules/admin/overview-window";
import {
  resolveOverviewSelection,
  overviewHref,
  reportSelection,
  type OverviewSelection,
  type OverviewView,
} from "@/modules/admin/overview-contract";
import {
  ChartLoading,
  PeriodToolbar,
  AccountSnapshot,
  LiveOrderQueue,
  LiveOrderPeriod,
  LiveUsers,
  OrderOverview,
  UserOverview,
} from "./dashboard-panels";

export const metadata = { title: "运营总览 · 商城管理", robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    period?: string | string[];
    date?: string | string[];
    to?: string | string[];
  }>;
}) {
  const t = await getAdminT();
  const { view, period: rawPeriod, date, to } = await searchParams;
  const showBehavior = view === "behavior";
  const showUsers = view === "users";
  const showOrders = view !== "products" && !showBehavior && !showUsers;
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) {
    if (reader.canReadCatalog) redirect("/admin/products");
    if (reader.canReadOrders) redirect("/admin/orders");
    if (reader.canReadCustomers) redirect("/admin/customers");
    if (reader.canManageContent) redirect("/admin/home");
    if (reader.canManageVideos) redirect("/admin/videos");
    if (reader.canManageLegal) redirect("/admin/legal");
    if (reader.canManageAppearance) redirect("/admin/system/settings");
    if (reader.canReadDiagnostics) redirect("/admin/logs");
    if (reader.canManageReviews) redirect("/admin/reviews");
    forbidden();
  }
  if (showBehavior && !reader.canReadBehavior) forbidden();
  if (showUsers && !reader.canReadCustomers) forbidden();
  const canOpen = showOrders ? !!reader.canReadOrders : !!reader.canReadCatalog;
  const { today } = await readOverviewClock();
  const selection = resolveOverviewSelection(rawPeriod, date, today, to);
  const panel: OverviewView = showOrders
    ? "orders"
    : showBehavior
      ? "behavior"
      : showUsers
        ? "users"
        : "products";
  const key =
    panel + ":" + selection.period + ":" + selection.date + ":" + (selection.endDate ?? "");
  return (
    <section aria-label={t("nav.overview")} className="space-y-5" data-admin-overview>
      <AdminPageHeader title={t("nav.overview")} description={t("overview.intro")} />
      <div className="mb-3">
        <RouteSegmentedControl
          label={t("overview.panel")}
          value={
            showOrders ? "orders" : showBehavior ? "behavior" : showUsers ? "users" : "products"
          }
          options={[
            {
              value: "orders",
              href: overviewHref("orders", selection),
              label: t("overview.orders"),
            },
            {
              value: "products",
              href: overviewHref("products", selection),
              label: t("overview.products"),
            },
            ...(reader.canReadCustomers
              ? [
                  {
                    value: "users",
                    href: overviewHref("users", selection),
                    label: t("overview.users"),
                  },
                ]
              : []),
            ...(reader.canReadBehavior
              ? [
                  {
                    value: "behavior",
                    href: overviewHref("behavior", selection),
                    label: t("overview.behavior"),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {showOrders && (
        <LiveOrderQueue
          canOpen={canOpen}
          canAfterSales={!!(reader.canReviewReturns || reader.canReceiveReturns)}
        />
      )}
      {showUsers && <AccountSnapshot />}
      {panel === "products" ? (
        <LiveProducts
          canOpen={canOpen}
          canReadSearch={!!reader.canReadBehavior}
          selection={selection}
          today={today}
        />
      ) : (
        <>
          <PeriodToolbar selection={selection} today={today} view={panel} />
          <Suspense
            key={key}
            fallback={
              showBehavior ? (
                <BehaviorOverviewLoading />
              ) : showUsers ? (
                <UserOverview />
              ) : (
                <OrderOverview selection={reportSelection(selection)} showStatus />
              )
            }
          >
            <OverviewStats panel={panel} selection={reportSelection(selection)} />
          </Suspense>
        </>
      )}
    </section>
  );
}

async function OverviewStats({
  panel,
  selection,
}: {
  panel: OverviewView;
  selection: OverviewSelection;
}) {
  if (panel === "behavior") return <BehaviorPanel selection={selection} />;
  if (panel === "users")
    return (
      <LiveUsers
        selection={selection}
        initial={await readUserOverview(selection.period, selection.date, selection.endDate)}
      />
    );
  return (
    <LiveOrderPeriod
      showStatus
      selection={selection}
      initial={await readOrderOverview(selection.period, false, selection.date, selection.endDate)}
    />
  );
}
async function BehaviorOverviewLoading() {
  const t = await getAdminT();
  return (
    <section aria-busy="true" className="space-y-4">
      <div className="space-y-3">
        <BehaviorSummaryHeader selected />
        <BehaviorMetrics />
      </div>
      <ChartLoading title={t("ops.traffic")} subtitle={t("ops.trafficNote")} />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartLoading title={t("ops.hot")} rows={5} />
        <ChartLoading title={t("ops.clicks")} rows={5} />
      </div>
    </section>
  );
}
