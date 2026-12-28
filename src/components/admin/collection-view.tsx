"use client";
import { useAdminT } from "@/i18n/admin/client";

import {
  AdminViewSwitcher,
  AdminRouteRefreshButton,
  type CollectionViewMode,
} from "./collection-controls";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";

type View = CollectionViewMode;
const changed = "mishop:collection-view";
const fallback = new Map<string, View>();

function preference(key: string): View {
  try {
    const value = localStorage.getItem(key);
    return value === "grid" || value === "list" ? value : (fallback.get(key) ?? "list");
  } catch {
    return fallback.get(key) ?? "list";
  }
}
function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener("storage", callback);
  };
}
function choose(key: string, view: View) {
  fallback.set(key, view);
  try {
    localStorage.setItem(key, view);
  } catch {}
  window.dispatchEvent(new Event(changed));
}

export default function AdminCollectionView({
  collection,
  search,
  filters,
  list,
  grid,
  refresh = false,
}: {
  collection: "products" | "customers" | "videos" | "banners";
  search: ReactNode;
  filters?: ReactNode;
  list: ReactNode;
  grid: ReactNode;
  refresh?: boolean;
}) {
  const t = useAdminT();
  const key = "mishop.admin." + collection + ".view";
  const read = useCallback(() => preference(key), [key]);
  const view = useSyncExternalStore(subscribe, read, () => "list" as const);
  return (
    <>
      <div
        data-admin-collection-toolbar
        className={
          filters ? "border-b border-neutral-200 px-5 pt-5" : "border-b border-neutral-200 p-5"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <div className="min-w-0 flex-auto">{search}</div>
          <div className="flex shrink-0 items-center gap-2">
            <AdminViewSwitcher
              value={view}
              onChange={(next) => choose(key, next)}
              label={
                collection === "banners"
                  ? t("home.ads")
                  : collection === "videos"
                    ? t("ops.video.view")
                    : collection === "products"
                      ? t("catalog.productMode")
                      : t("catalog.customerMode")
              }
            />
            {refresh && <AdminRouteRefreshButton />}
          </div>
        </div>
        {filters}
      </div>
      <div
        data-admin-collection-view={view}
        data-catalog-view={collection === "products" ? view : undefined}
        data-customer-view={collection === "customers" ? view : undefined}
      >
        {view === "list" ? list : grid}
      </div>
    </>
  );
}
