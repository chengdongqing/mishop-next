"use client";

import type { ReactNode } from "react";
import { useRouteLoading } from "@/components/ui/pagination/route-loading";
import styles from "./admin-skeleton.module.css";
import { collectionViewClasses } from "./collection-view-styles";

function Shimmer({ className = "" }: { className?: string }) {
  return <div className={styles.block + " " + className} />;
}

/** Keep the real table head and column widths; only replace changing records. */
export function CollectionRows({
  children,
  columns,
  count,
  product = false,
  loading = false,
  imageColumn = 0,
}: {
  children: ReactNode;
  columns: number;
  count: number;
  product?: boolean;
  loading?: boolean;
  imageColumn?: number;
}) {
  const pending = useRouteLoading()?.pending || loading;
  return (
    <tbody aria-busy={pending || undefined} className={pending ? styles.skeleton : undefined}>
      {pending
        ? Array.from({ length: Math.max(count, 6) }, (_, row) => (
            <tr key={row} aria-hidden="true" className="border-t border-neutral-100">
              {Array.from({ length: columns }, (_, column) => (
                <td
                  key={column}
                  data-catalog-actions={product && column === columns - 1 ? "" : undefined}
                  className={product ? "h-22 px-3 py-4" : "h-20 px-3 py-4"}
                >
                  {column === imageColumn ? (
                    <div className="flex items-center gap-3">
                      <Shimmer className="size-14 shrink-0" />
                      <div className="grid min-w-0 flex-1 gap-2">
                        <Shimmer className="h-3 w-full" />
                        <Shimmer className="h-2.5 w-2/3" />
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto grid max-w-24 gap-2">
                      <Shimmer className="h-3 w-full" />
                      {(column === columns - 1 || column === 2) && (
                        <Shimmer className="mx-auto h-3 w-3/4" />
                      )}
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))
        : children}
    </tbody>
  );
}

/** Grid mode has the same pending source and keeps its static sort bar. */
export function CollectionCards({
  children,
  count,
  loading = false,
}: {
  children?: ReactNode;
  count: number;
  loading?: boolean;
}) {
  const pending = useRouteLoading()?.pending;
  if (!pending && !loading) return children;
  return (
    <div aria-busy="true" className={styles.skeleton + " " + collectionViewClasses.grid}>
      {Array.from({ length: Math.max(count, 4) }, (_, i) => (
        <div aria-hidden="true" key={i} className={collectionViewClasses.card}>
          <div className={collectionViewClasses.cardImage}>
            <Shimmer className="aspect-[4/3] w-full" />
          </div>
          <div className={collectionViewClasses.cardBody + " grid gap-3"}>
            <Shimmer className="h-4 w-3/4" />
            <Shimmer className="h-4 w-1/2" />
            <Shimmer className="h-8 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CollectionRecords() {
  return (
    <div aria-busy="true" className={styles.skeleton}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} aria-hidden="true" className="grid gap-3 border-b border-neutral-100 p-5">
          <Shimmer className="h-5 w-1/3" />
          <Shimmer className="h-3.5 w-1/2" />
          <Shimmer className="h-6 w-2/5" />
        </div>
      ))}
    </div>
  );
}
