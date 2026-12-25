"use client";
import { useAdminT } from "@/i18n/admin/client";

import { ListBulletIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import styles from "./collection-view.module.css";

type View = "list" | "grid";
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
}: {
  collection: "products" | "customers";
  search: ReactNode;
  filters?: ReactNode;
  list: ReactNode;
  grid: ReactNode;
}) {
  const t = useAdminT();
  const key = "mishop.admin." + collection + ".view";
  const read = useCallback(() => preference(key), [key]);
  const view = useSyncExternalStore(subscribe, read, () => "list" as const);
  return (
    <>
      <div
        className={
          filters ? "border-b border-neutral-200 px-5 pt-5" : "border-b border-neutral-200 p-5"
        }
      >
        <div className={styles.toolbar}>
          <div className="min-w-0 flex-1">{search}</div>
          <div
            className={styles.switch}
            role="group"
            aria-label={
              collection === "products" ? t("catalog.productMode") : t("catalog.customerMode")
            }
          >
            <button
              type="button"
              title={t("catalog.grid")}
              aria-label={t("catalog.grid")}
              aria-pressed={view === "grid"}
              onClick={() => choose(key, "grid")}
            >
              <Squares2X2Icon aria-hidden="true" />
            </button>
            <button
              type="button"
              title={t("catalog.list")}
              aria-label={t("catalog.list")}
              aria-pressed={view === "list"}
              onClick={() => choose(key, "list")}
            >
              <ListBulletIcon aria-hidden="true" />
            </button>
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
