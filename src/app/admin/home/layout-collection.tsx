"use client";
import { useState } from "react";
import { useAdminT } from "@/i18n/admin/client";
import type { readHomeContent } from "@/modules/admin/content";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import AdminCollectionView from "@/components/admin/collection-view";
import { CollectionRows, CollectionCards } from "@/components/admin/collection-loading";
import {
  collectionListClasses,
  collectionViewClasses,
} from "@/components/admin/collection-view-styles";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import AdminModal from "@/components/admin/admin-modal";
import { ListBulletIcon, TrashIcon } from "@heroicons/react/24/outline";
import Pagination from "@/components/ui/pagination";
import AdminMoreActions from "@/components/admin/more-actions";
import { updateContent } from "./actions";
import ContentEdit, { type Field } from "./content-edit";

type Data = Awaited<ReturnType<typeof readHomeContent>>;
type Resource = "nav" | "hero" | "brick" | "quickLink";
type Destination = { value: string; label: string; parentId?: number };
function navFields(
  t: ReturnType<typeof useAdminT>,
  data: Data,
  destinations: Destination[],
  nav?: Data["navs"][number],
): Field[] {
  return [
    {
      name: "name",
      label: t("home.navName"),
      value: nav?.name,
      translations: nav?.translations,
      required: true,
    },
    {
      name: "navMode",
      label: t("home.navType"),
      type: "radio",
      value: nav?.href ? "link" : "products",
      options: [
        { value: "products", label: t("home.productMenu") },
        { value: "link", label: t("home.navLink") },
      ],
    },
    {
      name: "href",
      label: t("home.linkUrl"),
      type: "destination",
      value: nav?.href ?? "",
      required: true,
      options: destinations,
      visibleWhen: { field: "navMode", value: "link" },
    },
    {
      name: "items",
      label: t("ops.category.related"),
      type: "items",
      required: true,
      limit: 6,
      options: data.productOptions.map((p) => ({ value: String(p.id), label: p.name })),
      value: data.navItems.filter((i) => i.parentId === nav?.id).map((i) => String(i.productId)),
      visibleWhen: { field: "navMode", value: "products" },
    },
  ];
}
export function LayoutCreate({
  resource,
  data,
  destinations,
}: {
  resource: Resource;
  data: Data;
  destinations: Destination[];
}) {
  const t = useAdminT();
  const name: Field = {
    name: "name",
    label: t(
      resource === "nav"
        ? "home.navName"
        : resource === "brick"
          ? "home.floorName"
          : "home.entryName",
    ),
    required: true,
  };
  const fields: Field[] =
    resource === "nav"
      ? navFields(t, data, destinations)
      : resource === "quickLink"
        ? [
            { name: "title", label: t("home.entryName"), required: true },
            { name: "icon", label: t("home.icon"), media: "image", required: true },
            {
              name: "href",
              label: t("home.linkUrl"),
              type: "destination",
              options: destinations,
              required: true,
            },
            {
              name: "target",
              label: t("home.target"),
              type: "radio",
              value: "_blank",
              options: [
                { value: "_blank", label: t("home.newTab") },
                { value: "_self", label: t("home.sameTab") },
              ],
            },
            { name: "enabled", label: t("ops.visible.store"), type: "check", value: true },
          ]
        : [
            name,
            ...(resource === "hero"
              ? [
                  {
                    name: "items",
                    label: t("home.related"),
                    type: "items" as const,
                    limit: 24,
                    visual: true,
                    options: [
                      ...data.productOptions.map((p) => ({
                        value: "product:" + p.id,
                        label: p.name,
                        pictureUrl: p.pictureUrl,
                      })),
                      ...(resource === "hero"
                        ? data.categoryOptions.map((p) => ({
                            value: "category:" + p.id,
                            label: p.name,
                            parentId: p.parentId,
                            pictureUrl: p.pictureUrl,
                          }))
                        : []),
                      ...(resource === "hero"
                        ? data.labelOptions.map((p) => ({
                            value: "label:" + p.id,
                            label: p.name,
                            parentId: p.parentId,
                            pictureUrl: p.pictureUrl,
                          }))
                        : []),
                    ],
                  },
                ]
              : []),
          ];
  return <ContentEdit kind={resource} fields={fields} />;
}
type Entry = {
  id: number;
  title: string;
  detail: string;
  fields: Field[];
  icon?: string;
  enabled?: boolean;
  nav?: { name: string; href: string | null; items: number[] };
};
export default function LayoutCollection({
  resource,
  data,
  destinations,
}: {
  resource: Resource;
  data: Data;
  destinations: Destination[];
}) {
  const t = useAdminT();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const products = data.productOptions.map((p) => ({
    value: String(p.id),
    label: p.name,
    pictureUrl: p.pictureUrl,
  }));
  const choices = [
    ...products.map((p) => ({
      value: "product:" + p.value,
      label: p.label,
      pictureUrl: p.pictureUrl,
    })),
    ...data.categoryOptions.map((p) => ({
      value: "category:" + p.id,
      label: p.name,
      parentId: p.parentId,
      pictureUrl: p.pictureUrl,
    })),
    ...data.labelOptions.map((p) => ({
      value: "label:" + p.id,
      label: p.name,
      parentId: p.parentId,
      pictureUrl: p.pictureUrl,
    })),
  ];
  const entries: Entry[] =
    resource === "nav"
      ? data.navs.map((nav) => {
          const items = data.navItems
            .filter((i) => i.parentId === nav.id)
            .map((i) => String(i.productId));
          return {
            id: nav.id,
            title: nav.name,
            detail:
              nav.href ||
              items.map((id) => products.find((p) => p.value === id)?.label ?? id).join("、"),
            nav: { name: nav.name, href: nav.href, items: items.map(Number) },
            fields: navFields(t, data, destinations, nav),
          };
        })
      : resource === "hero"
        ? data.hero.map((row) => {
            const items = data.heroItems
              .filter((i) => i.parentId === row.id)
              .map((i) => i.type + ":" + i.associatedId);
            return {
              id: row.id,
              title: row.name,
              detail: items
                .map((id) => choices.find((p) => p.value === id)?.label ?? id)
                .join("、"),
              fields: [
                {
                  name: "name",
                  label: t("home.entryName"),
                  value: row.name,
                  translations: row.translations,
                  required: true,
                },
                {
                  name: "items",
                  label: t("home.related"),
                  type: "items",
                  options: choices,
                  limit: 24,
                  value: items,
                },
              ],
            };
          })
        : resource === "brick"
          ? data.bricks.map((row) => ({
              id: row.id,
              title: row.name,
              detail: data.tabs
                .filter((tab) => tab.parentId === row.id)
                .map((tab) => tab.name)
                .join("、"),
              fields: [
                {
                  name: "name",
                  label: t("home.floorName"),
                  value: row.name,
                  translations: row.translations,
                  required: true,
                },
              ],
            }))
          : data.quickLinks.map((row) => ({
              id: row.id,
              title: row.title,
              detail: row.href,
              icon: row.icon,
              enabled: row.enabled,
              fields: [
                {
                  name: "sortNo",
                  label: t("ops.sort"),
                  type: "number",
                  value: row.sortNo,
                  hidden: true,
                },
                {
                  name: "title",
                  label: t("home.entryName"),
                  value: row.title,
                  translations: row.translations,
                  required: true,
                },
                {
                  name: "icon",
                  label: t("home.icon"),
                  media: "image",
                  value: row.icon,
                  required: true,
                },
                { name: "href", label: t("home.linkUrl"), value: row.href, required: true },
                {
                  name: "target",
                  label: t("home.target"),
                  type: "radio",
                  value: row.target,
                  options: [
                    { value: "_blank", label: t("home.newTab") },
                    { value: "_self", label: t("home.sameTab") },
                  ],
                },
                {
                  name: "enabled",
                  label: t("ops.visible.store"),
                  type: "check",
                  value: row.enabled,
                },
              ],
            }));
  const matching = entries.filter((row) =>
    (row.title + " " + row.detail).toLowerCase().includes(query.toLowerCase()),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(matching.length / 20)));
  const visible = resource === "nav" ? matching : matching.slice((current - 1) * 20, current * 20);
  return (
    <section data-admin-collection-surface className="min-w-0">
      <AdminCollectionView
        collection="banners"
        refresh
        search={
          <AdminSubmitSearch
            className="w-full min-w-0 max-w-[300px]"
            key={query}
            allowClear
            defaultValue={query}
            placeholder={t("common.search")}
            onSearch={(q) => {
              setQuery(q);
              setPage(1);
            }}
          />
        }
        list={
          <SortableVideos videos={entries} visible={visible} resource={resource}>
            {(rows, disabled) => (
              <div className="overflow-x-auto">
                <table className={collectionListClasses.table + " min-w-[600px]"}>
                  <thead className={collectionListClasses.heading}>
                    <tr>
                      <th className="p-4 text-start">
                        {t(resource === "nav" ? "home.navName" : "home.entryName")}
                      </th>
                      {resource === "nav" && <th>{t("home.navType")}</th>}
                      <th>{t("home.related")}</th>
                      <th className="w-32">{t("common.actions")}</th>
                    </tr>
                  </thead>
                  <CollectionRows columns={resource === "nav" ? 4 : 3} count={rows.length}>
                    {rows.map((row) => (
                      <LayoutItem
                        key={row.id}
                        row={row}
                        resource={resource}
                        disabled={disabled}
                        data={data}
                      />
                    ))}
                  </CollectionRows>
                </table>
              </div>
            )}
          </SortableVideos>
        }
        grid={
          <SortableVideos videos={entries} visible={visible} resource={resource} grid>
            {(rows, disabled) => (
              <CollectionCards count={rows.length}>
                <div className={collectionViewClasses.grid}>
                  {rows.map((row) => (
                    <LayoutItem
                      key={row.id}
                      row={row}
                      resource={resource}
                      disabled={disabled}
                      data={data}
                      grid
                    />
                  ))}
                </div>
              </CollectionCards>
            )}
          </SortableVideos>
        }
      />
      {resource !== "nav" && matching.length > 20 && (
        <div className={collectionListClasses.pagination}>
          <Pagination
            compact
            showTotal
            pageSize={20}
            total={matching.length}
            current={current}
            onChange={setPage}
          />
        </div>
      )}
    </section>
  );
}
function LayoutItem({
  row,
  resource,
  disabled,
  grid,
  data,
}: {
  row: Entry;
  resource: Resource;
  disabled: boolean;
  grid?: boolean;
  data: Data;
}) {
  const t = useAdminT();
  const h = useVideoHandle(row, disabled);
  const actions = (
    <AdminRowActions>
      <ContentEdit kind={resource} id={row.id} fields={row.fields} />
      {row.nav && <NavDelete row={row} disabled={disabled} />}
      {resource === "brick" && <FloorTabs data={data} parentId={row.id} />}
    </AdminRowActions>
  );
  return grid ? (
    <article
      ref={h.ref}
      style={h.style}
      data-admin-collection-card
      className={collectionViewClasses.card}
    >
      <div className={collectionViewClasses.cardBody}>
        {h.handle}
        <p className="font-semibold">{row.title}</p>
        {row.nav && (
          <p className="text-xs font-medium">
            {t(row.nav.href ? "home.navLink" : "home.productMenu")}
          </p>
        )}
        <p className="text-xs text-neutral-500">{row.detail}</p>
      </div>
      <div className={collectionViewClasses.cardActions + " flex justify-end"}>{actions}</div>
    </article>
  ) : (
    <tr ref={h.ref} style={h.style}>
      <th scope="row" className="p-4 text-start">
        <div className="flex items-center gap-3">
          {h.handle}
          {row.title}
        </div>
      </th>
      {row.nav && <td>{t(row.nav.href ? "home.navLink" : "home.productMenu")}</td>}
      <td className="text-xs text-neutral-500">{row.detail}</td>
      <td>{actions}</td>
    </tr>
  );
}
function NavDelete({ row, disabled }: { row: Entry; disabled: boolean }) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <AdminMoreActions
        disabled={disabled}
        items={[
          {
            key: "delete",
            label: t("common.delete"),
            danger: true,
            icon: <TrashIcon className="size-4" />,
            onClick: () => {
              setFailed(false);
              setOpen(true);
            },
          },
        ]}
      />
      {open && (
        <AdminModal
          open
          title={t("common.delete")}
          width={420}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          maskClosable={false}
          onCancel={() => setOpen(false)}
          onOk={async () => {
            try {
              const result = await updateContent({
                kind: "nav",
                action: "delete",
                id: row.id,
                expected: row.nav,
              });
              if (result.ok) setOpen(false);
              else setFailed(true);
            } catch {
              setFailed(true);
            }
          }}
        >
          <p>{row.title}</p>
          {failed && <p role="alert">{t("ops.save.unconfirmed")}</p>}
        </AdminModal>
      )}
    </>
  );
}
function FloorTabs({ data, parentId }: { data: Data; parentId: number }) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const products = data.productOptions.map((p) => ({
    value: String(p.id),
    label: p.name,
    pictureUrl: p.pictureUrl,
  }));
  const fields = (tab?: Data["tabs"][number]): Field[] => [
    {
      name: "name",
      label: t("home.tabTitle"),
      value: tab?.name,
      translations: tab?.translations,
      required: true,
    },
    { name: "keyword", label: t("home.keyword"), value: tab?.keyword ?? "" },
    {
      name: "items",
      label: t("ops.category.related"),
      type: "items",
      options: products,
      limit: 8,
      value: data.tabItems.filter((i) => i.parentId === tab?.id).map((i) => String(i.productId)),
    },
  ];
  return (
    <>
      <AdminRowAction
        label={t("home.related")}
        icon={<ListBulletIcon className="size-[18px]" />}
        onClick={() => setOpen(true)}
      />
      {open && (
        <AdminModal open title={t("home.related")} footer={null} onCancel={() => setOpen(false)}>
          <ContentEdit kind="tab" parentId={parentId} label={t("home.addTab")} fields={fields()} />
          <SortableVideos
            videos={data.tabs}
            visible={data.tabs.filter((tab) => tab.parentId === parentId)}
            resource="tab"
          >
            {(rows, disabled) => (
              <div className="space-y-2">
                {rows.map((tab) => (
                  <TabItem key={tab.id} tab={tab} disabled={disabled} fields={fields(tab)} />
                ))}
              </div>
            )}
          </SortableVideos>
        </AdminModal>
      )}
    </>
  );
}
function TabItem({
  tab,
  disabled,
  fields,
}: {
  tab: Data["tabs"][number];
  disabled: boolean;
  fields: Field[];
}) {
  const h = useVideoHandle({ id: tab.id, title: tab.name }, disabled);
  return (
    <div ref={h.ref} style={h.style} className="flex items-center gap-2 rounded-lg bg-white p-2">
      {h.handle}
      <span>{tab.name}</span>
      <ContentEdit kind="tab" id={tab.id} parentId={tab.parentId} fields={fields} />
    </div>
  );
}
