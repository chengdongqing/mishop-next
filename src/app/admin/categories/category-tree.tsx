"use client";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { useRouteLoading } from "@/components/ui/pagination/route-loading";
import { CollectionRows } from "@/components/admin/collection-loading";
import AdminPageHeader from "@/components/admin/page-header";
import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
import { useAdminT } from "@/i18n/admin/client";
import Link from "next/link";
import ProductThumbnail from "../products/thumbnail";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import { updateTaxonomy } from "./actions";

type Row = {
  id: number;
  parentId: number;
  name: string;
  pictureUrl: string | null;
  products: number;
  sortNo: number;
  actions: ReactNode;
};
function CategoryTree({ rows, canEdit, query }: { rows: Row[]; canEdit: boolean; query: string }) {
  const t = useAdminT();
  const [expanded, setExpanded] = useState<Set<number>>(
    () => new Set(rows.filter((r) => !r.parentId).map((r) => r.id)),
  );
  const matches = new Set(
    rows.filter((r) => r.name.toLowerCase().includes(query.toLowerCase())).map((r) => r.id),
  );
  const roots = rows.filter((r) => !r.parentId || !rows.some((p) => p.id === r.parentId));
  const [collapsedForDrag, setCollapsedForDrag] = useState<Set<number> | null>(null);
  const dragPrepared = useRef(false);
  const collapseGroup = (group: Row[], activeId: number) => {
    if (
      dragPrepared.current ||
      !group.some((row) => expanded.has(row.id) && rows.some((child) => child.parentId === row.id))
    )
      return;
    const active = document.querySelector<HTMLElement>(`[data-category-sort-id="${activeId}"]`);
    const position = active?.getBoundingClientRect().top;
    const scroll = document.scrollingElement;
    dragPrepared.current = true;
    // Collapse before the pointer sensor reaches its activation threshold. A
    // temporary bottom gutter keeps the scrollable range from being clamped.
    flushSync(() => setCollapsedForDrag(new Set(group.map((row) => row.id))));
    if (active && scroll && position !== undefined) {
      scroll.scrollTop += active.getBoundingClientRect().top - position;
    }
  };
  const finishSort = (dropped: boolean) => {
    dragPrepared.current = false;
    if (dropped && collapsedForDrag)
      setExpanded((prev) => {
        const next = new Set(prev);
        collapsedForDrag.forEach((id) => next.delete(id));
        return next;
      });
    setCollapsedForDrag(null);
  };
  const render = (row: Row, depth: number, seen: Set<number>): ReactNode => {
    if (seen.has(row.id)) return null;
    const children = rows.filter((r) => r.parentId === row.id);
    const included = (r: Row, visited: Set<number>): boolean => {
      if (matches.has(r.id)) return true;
      if (visited.has(r.id)) return false;
      return rows
        .filter((c) => c.parentId === r.id)
        .some((c) => included(c, new Set([...visited, r.id])));
    };
    if (query && !included(row, new Set())) return null;
    const open = !!query || (expanded.has(row.id) && !collapsedForDrag?.has(row.id));
    return (
      <CategoryFrame key={row.id} id={row.id} disabled={!canEdit || !!query}>
        {(handle) => (
          <div role="rowgroup" className="space-y-2">
            <div
              role="row"
              className="taxonomy-row grid grid-cols-[minmax(200px,1fr)_128px_128px] items-center text-center text-sm"
            >
              <div
                role="cell"
                className="flex items-center gap-2 text-start min-w-0 p-4"
                style={{ paddingInlineStart: 16 + depth * 24 }}
              >
                {handle}
                {depth > 0 && (
                  <span aria-hidden className="h-5 w-4 border-b border-s-2 border-neutral-300" />
                )}
                {children.length > 0 ? (
                  <button
                    type="button"
                    aria-label={row.name}
                    aria-expanded={open}
                    className="size-8 shrink-0 inline-flex cursor-pointer items-center justify-center rounded-full hover:bg-neutral-500/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
                    onClick={() =>
                      setExpanded((prev) => {
                        const next = new Set(prev);
                        if (next.has(row.id)) next.delete(row.id);
                        else next.add(row.id);
                        return next;
                      })
                    }
                  >
                    {open ? (
                      <ChevronDownIcon className="size-4" />
                    ) : (
                      <ChevronRightIcon className="size-4 rtl:rotate-180" />
                    )}
                  </button>
                ) : (
                  <span className="size-8 shrink-0" aria-hidden />
                )}
                <ProductThumbnail src={row.pictureUrl} />
                <span className="min-w-0 wrap-anywhere font-semibold">{row.name}</span>
              </div>
              <div role="cell">
                <Link href={"/admin/products?category=" + row.id}>{row.products}</Link>
              </div>
              <div role="cell">{row.actions}</div>
            </div>
            {open && (
              <CategoryGroup
                rows={children}
                parentId={row.id}
                onSortStart={(id) => collapseGroup(children, id)}
                onSortFinish={finishSort}
                render={(c) => render(c, depth + 1, new Set([...seen, row.id]))}
              />
            )}
          </div>
        )}
      </CategoryFrame>
    );
  };
  return (
    <div data-admin-collection-view="list" className="overflow-x-auto">
      <div
        role="table"
        className="min-w-[600px] space-y-2 taxonomy-tree"
        style={{ overflowAnchor: "none", paddingBottom: collapsedForDrag ? "100dvh" : undefined }}
      >
        <div
          role="row"
          className="taxonomy-heading grid grid-cols-[minmax(200px,1fr)_128px_128px] items-center text-center text-xs font-semibold"
        >
          <span role="columnheader" className="p-4 text-start">
            {t("ops.category.name")}
          </span>
          <span role="columnheader">{t("ops.category.related")}</span>
          <span role="columnheader">{t("common.actions")}</span>
        </div>
        <CategoryGroup
          rows={roots}
          parentId={0}
          onSortStart={(id) => collapseGroup(roots, id)}
          onSortFinish={finishSort}
          render={(r) => render(r, 0, new Set())}
        />
        {!matches.size && (
          <p role="status" className="py-16 text-center text-sm text-neutral-500">
            {t("ops.category.empty")}
          </p>
        )}
      </div>
    </div>
  );
}
function TaxonomyToolbar({
  tabs,
  placeholder,
  query,
  onSearch,
  fieldKey,
}: {
  tabs: ReactNode;
  placeholder: string;
  query: string;
  onSearch: (value: string) => void;
  fieldKey: string;
}) {
  return (
    <div data-admin-collection-toolbar className="border-b border-neutral-200 px-5 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-auto">
          <AdminSubmitSearch
            key={fieldKey}
            className="w-full min-w-0 max-w-[300px]"
            allowClear
            defaultValue={query}
            placeholder={placeholder}
            onSearch={onSearch}
          />
        </div>
        <AdminRouteRefreshButton />
      </div>
      <div className="mt-3 overflow-x-auto pb-1">{tabs}</div>
    </div>
  );
}
type LabelRow = {
  id: number;
  categoryId: number;
  name: string;
  pictureUrl: string | null;
  products: number;
  category: string;
  actions: ReactNode;
};
function LabelList({
  rows,
  query,
  canEdit,
}: {
  rows: LabelRow[];
  query: string;
  canEdit: boolean;
}) {
  const t = useAdminT();
  const visible = rows.filter((row) =>
    (row.name + " " + row.category).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div data-admin-collection-view="list" className="overflow-x-auto">
      <div role="table" className="min-w-[600px] space-y-2">
        <div
          role="row"
          className="taxonomy-heading grid grid-cols-[minmax(200px,1fr)_128px_128px] items-center text-center text-xs font-semibold"
        >
          <span role="columnheader" className="p-4 text-start">
            {t("ops.tag.name")}
          </span>
          <span role="columnheader" className="w-32">
            {t("ops.category.related")}
          </span>
          <span role="columnheader" className="w-32">
            {t("common.actions")}
          </span>
        </div>
        {[...new Set(rows.map((row) => row.categoryId))].map((categoryId) => {
          const group = rows.filter((row) => row.categoryId === categoryId);
          const visibleGroup = visible.filter((row) => row.categoryId === categoryId);
          return visibleGroup.length ? (
            <SortableVideos
              key={categoryId}
              videos={group}
              visible={visibleGroup}
              onSave={(before, after) =>
                updateTaxonomy({
                  kind: "label",
                  action: "reorder",
                  parentId: categoryId,
                  before,
                  after,
                })
              }
            >
              {(ordered, disabled) => (
                <div role="rowgroup" className="space-y-2 pt-3">
                  <div
                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[var(--admin-text,#333)]"
                    role="row"
                  >
                    <span role="cell" aria-colspan={3} className="flex items-center gap-2">
                      {group[0].category}
                      <span className="text-xs font-normal text-[var(--admin-muted,#616161)]">
                        {group.length}
                      </span>
                    </span>
                  </div>
                  {ordered.map((row) => (
                    <LabelItem key={row.id} row={row} disabled={!canEdit || disabled || !!query} />
                  ))}
                </div>
              )}
            </SortableVideos>
          ) : null;
        })}
        {!visible.length && (
          <div role="rowgroup" className="space-y-2">
            <p role="status" className="py-16 text-center text-sm text-neutral-500">
              {t("ops.tag.empty")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function LabelItem({ row, disabled }: { row: LabelRow; disabled: boolean }) {
  const { ref, style, handle } = useVideoHandle({ id: row.id, title: row.name }, disabled);
  return (
    <div
      ref={ref}
      style={style}
      role="row"
      className="taxonomy-row grid grid-cols-[minmax(200px,1fr)_128px_128px] items-center text-center text-sm"
    >
      <div role="rowheader" className="p-4 text-start">
        <div className="flex items-center gap-3">
          {handle}
          <ProductThumbnail src={row.pictureUrl} />
          <span className="min-w-0 wrap-anywhere font-semibold">{row.name}</span>
        </div>
      </div>
      <div role="cell">{row.products}</div>
      <div role="cell">{row.actions}</div>
    </div>
  );
}

export function TaxonomyWorkspace({
  view,
  categories,
  labels,
  canEdit,
  labelOrderReady,
  categoryAction,
  labelAction,
}: {
  view: "categories" | "labels";
  categories: Row[];
  labels: LabelRow[];
  canEdit: boolean;
  labelOrderReady: boolean;
  categoryAction: ReactNode;
  labelAction: ReactNode;
}) {
  const t = useAdminT();
  const pending = useRouteLoading()?.pending;
  const [queries, setQueries] = useState({ categories: "", labels: "" });
  const tabs = (
    <RouteSegmentedControl
      label={t("ops.category.module")}
      value={view}
      options={[
        { value: "categories", label: t("ops.category.manage"), href: "/admin/categories" },
        { value: "labels", label: t("ops.tag.manage"), href: "/admin/categories?view=labels" },
      ]}
    />
  );
  return (
    <>
      <AdminPageHeader
        variant="workspace"
        title={t("nav.categories")}
        actions={view === "categories" ? categoryAction : labelAction}
      />
      <section data-admin-collection-surface className="min-w-0">
        <TaxonomyToolbar
          tabs={tabs}
          fieldKey={view}
          query={queries[view]}
          placeholder={t(view === "categories" ? "ops.category.name" : "ops.tag.name")}
          onSearch={(value) => setQueries((prev) => ({ ...prev, [view]: value }))}
        />
        {pending ? (
          <TaxonomyListSkeleton view={view} />
        ) : view === "categories" ? (
          <CategoryTree rows={categories} canEdit={canEdit} query={queries.categories} />
        ) : (
          <LabelList rows={labels} query={queries.labels} canEdit={canEdit && labelOrderReady} />
        )}
      </section>
    </>
  );
}

export function TaxonomyListSkeleton({ view }: { view: "categories" | "labels" }) {
  const t = useAdminT();
  const isLabel = view === "labels";
  return (
    <div data-admin-collection-view="list" className="overflow-x-auto">
      <table className={collectionListClasses.table + " min-w-[600px]"}>
        <thead className={collectionListClasses.heading}>
          <tr>
            <th scope="col" className="p-4 text-start">
              {t(isLabel ? "ops.tag.name" : "ops.category.name")}
            </th>
            <th scope="col" className="w-32">
              {t("ops.category.related")}
            </th>
            <th scope="col" className="w-32">
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <CollectionRows loading columns={3} count={6}>
          {null}
        </CollectionRows>
      </table>
    </div>
  );
}

function CategoryFrame({
  id,
  disabled,
  children,
}: {
  id: number;
  disabled: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const h = useVideoHandle({ id }, disabled, undefined, true);
  return (
    <div ref={h.ref} style={h.style} data-category-sort-id={id}>
      {children(h.handle)}
    </div>
  );
}
function CategoryGroup({
  rows,
  parentId,
  render,
  onSortStart,
  onSortFinish,
}: {
  rows: Row[];
  parentId: number;
  render: (row: Row) => ReactNode;
  onSortStart: (id: number) => void;
  onSortFinish: (dropped: boolean) => void;
}) {
  if (!rows.length) return null;
  return (
    <SortableVideos
      videos={rows}
      visible={rows}
      onSortStart={onSortStart}
      onSortFinish={onSortFinish}
      onSave={(before, after) =>
        updateTaxonomy({ kind: "category", action: "reorder", parentId, before, after })
      }
    >
      {(ordered) => <div className="space-y-2">{ordered.map(render)}</div>}
    </SortableVideos>
  );
}
