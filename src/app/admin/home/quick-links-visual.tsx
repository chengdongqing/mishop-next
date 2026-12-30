"use client";

import { useState, useTransition, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { PhotoIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import type { readHomeContent } from "@/modules/admin/content";
import { collectionViewClasses } from "@/components/admin/collection-view-styles";
import AdminModal from "@/components/admin/admin-modal";
import AdminMoreActions from "@/components/admin/more-actions";
import PublicationSwitch from "@/components/admin/publication-switch";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import ContentEdit, { type Field } from "./content-edit";
import { updateContent } from "./actions";
import { useHomeContentText } from "./content-language";

type Data = Awaited<ReturnType<typeof readHomeContent>>;
type QuickLink = Data["quickLinks"][number];
type Destination = { value: string; label: string; parentId?: number };
type Translate = ReturnType<typeof useAdminT>;
const visibleLimit = 6;
const gridClass = "grid max-w-[560px] grid-cols-2 gap-3 sm:grid-cols-3";

function quickFields(t: Translate, destinations: Destination[], row?: QuickLink): Field[] {
  return [
    {
      name: "title",
      label: t("home.entryName"),
      value: row?.title,
      translations: row?.translations,
      required: true,
    },
    {
      name: "icon",
      label: t("home.icon"),
      media: "image",
      value: row?.icon,
      required: true,
    },
    {
      name: "href",
      label: t("home.linkUrl"),
      type: "destination",
      value: row?.href,
      options: destinations,
      required: true,
    },
    {
      name: "target",
      label: t("home.target"),
      type: "radio",
      value: row?.target ?? "_self",
      options: [
        { value: "_self", label: t("home.sameTab") },
        { value: "_blank", label: t("home.newTab") },
      ],
    },
    ...(!row
      ? [{ name: "enabled", label: t("ops.visible.store"), type: "check" as const, value: true }]
      : []),
  ];
}

export function QuickLinkCreate({ destinations }: { destinations: Destination[] }) {
  const t = useAdminT();
  return (
    <ContentEdit
      kind="quickLink"
      label={t("home.addEntry")}
      fields={quickFields(t, destinations)}
    />
  );
}

export default function QuickLinksVisual({
  data,
  destinations,
}: {
  data: Data;
  destinations: Destination[];
}) {
  const t = useAdminT();
  // Match storefront's enabled/order/limit query; retain every other record for
  // management. Only enabled slots reorder, so disabling an entry never discards it.
  const enabled = data.quickLinks.filter((row) => row.enabled);
  const disabled = data.quickLinks.filter((row) => !row.enabled);
  const [selectedId, setSelectedId] = useState<number>();
  return (
    <section data-admin-collection-surface className="min-w-0 space-y-5">
      <SortableVideos videos={data.quickLinks} visible={enabled} resource="quickLink" grid>
        {(rows, sortingDisabled) => {
          const preview = rows.slice(0, visibleLimit);
          const selected = preview.find((row) => row.id === selectedId) ?? preview[0];
          return (
            <>
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-semibold">{t("home.heroLinks")}</h2>
                  <span className="text-xs tabular-nums text-neutral-500">
                    {Math.min(rows.length, visibleLimit)} / {visibleLimit}
                  </span>
                </div>
                {rows.length ? (
                  <div className="flex flex-wrap items-start gap-4">
                    <div
                      data-admin-quick-link-preview
                      data-quick-links-panel
                      data-columns={rows.length > 4 ? 3 : rows.length > 1 ? 2 : 1}
                    >
                      {preview.map((row) => (
                        <QuickLinkSlot
                          key={row.id}
                          row={row}
                          sortingDisabled={sortingDisabled}
                          selected={selected?.id === row.id}
                          onSelect={() => setSelectedId(row.id)}
                        />
                      ))}
                    </div>
                    {selected && (
                      <QuickLinkCard
                        key={selected.id}
                        row={selected}
                        destinations={destinations}
                        compact
                      />
                    )}
                  </div>
                ) : (
                  <p
                    role="status"
                    className="rounded-xl border border-dashed border-neutral-500/20 py-12 text-center text-sm text-neutral-500"
                  >
                    {t("home.noQuick")}
                  </p>
                )}
              </section>
              {rows.length > visibleLimit && (
                <section className="space-y-3">
                  <h2 className="font-semibold">
                    {t("home.quickReserve")}{" "}
                    <span className="text-xs font-normal text-neutral-500">
                      {rows.length - visibleLimit}
                    </span>
                  </h2>
                  <div className={gridClass}>
                    {rows.slice(visibleLimit).map((row) => (
                      <SortableQuickLink
                        key={row.id}
                        row={row}
                        destinations={destinations}
                        sortingDisabled={sortingDisabled}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          );
        }}
      </SortableVideos>
      {disabled.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">
            {t("ops.disabled")}{" "}
            <span className="text-xs font-normal text-neutral-500">{disabled.length}</span>
          </h2>
          <div className={gridClass}>
            {disabled.map((row) => (
              <QuickLinkCard key={row.id} row={row} destinations={destinations} />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function QuickLinkSlot({
  row,
  sortingDisabled,
  selected,
  onSelect,
}: {
  row: QuickLink;
  sortingDisabled: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const name = useHomeContentText()(row.title, row.translations, "title");
  const h = useVideoHandle(row, sortingDisabled, undefined, true);
  return (
    <div ref={h.ref} style={h.style} data-quick-links-cell className="group">
      <button
        type="button"
        data-quick-links-content
        aria-pressed={selected}
        onClick={onSelect}
        className="cursor-pointer aria-pressed:bg-white/10 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-white"
      >
        <QuickLinkIcon key={row.icon} src={row.icon} />
        <span className="max-w-full truncate">{name}</span>
      </button>
      {!sortingDisabled && (
        <div className="absolute end-0 top-0 z-10 opacity-0 focus-within:opacity-100 group-hover:opacity-100 [&>button]:size-6 [&>button]:text-white [&>button>svg]:size-4">
          {h.handle}
        </div>
      )}
    </div>
  );
}

function SortableQuickLink({
  row,
  destinations,
  sortingDisabled,
}: {
  row: QuickLink;
  destinations: Destination[];
  sortingDisabled: boolean;
}) {
  const handle = useVideoHandle(row, sortingDisabled, undefined, true);
  return (
    <QuickLinkCard
      row={row}
      destinations={destinations}
      dragHandle={handle.handle}
      setNodeRef={handle.ref}
      style={handle.style}
    />
  );
}

function QuickLinkIcon({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return !failed && /^(https?:\/\/|\/[^/])/.test(src) ? (
    <Image
      src={src}
      alt=""
      width={24}
      height={24}
      className="size-6 object-contain"
      unoptimized
      onError={() => setFailed(true)}
    />
  ) : (
    <PhotoIcon className="size-6" aria-hidden />
  );
}

function QuickLinkCard({
  row,
  destinations,
  dragHandle,
  setNodeRef,
  style,
  compact,
}: {
  row: QuickLink;
  destinations: Destination[];
  dragHandle?: ReactNode;
  setNodeRef?: (element: HTMLElement | null) => void;
  style?: CSSProperties;
  compact?: boolean;
}) {
  const t = useAdminT();
  const name = useHomeContentText()(row.title, row.translations, "title");
  const [deleting, setDeleting] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  return (
    <article
      ref={setNodeRef}
      style={style}
      data-admin-collection-card
      data-admin-quick-link={row.id}
      className={collectionViewClasses.card + (compact ? " w-[192px] max-w-full" : "")}
    >
      {compact ? (
        <div className="min-w-0 px-3 pt-3">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="mt-1 truncate text-xs text-neutral-500" title={row.href}>
            {row.href}
          </p>
        </div>
      ) : (
        <ContentEdit
          kind="quickLink"
          id={row.id}
          fields={quickFields(t, destinations, row)}
          trigger={(open) => (
            <button
              type="button"
              aria-label={t("common.edit") + " " + row.title}
              onClick={open}
              className="m-2 flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-[#454852] px-3 py-2 text-center text-white transition-colors hover:bg-[#565b65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-focus)]"
            >
              <QuickLinkIcon key={row.icon} src={row.icon} />
              <span className="max-w-full truncate text-sm font-medium">{name}</span>
            </button>
          )}
        />
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 p-2">
        <div className="flex min-w-0 items-center">
          {dragHandle}
          <PublicationSwitch
            name={row.title}
            enabled={row.enabled}
            action={t(row.enabled ? "catalog.unpublish" : "catalog.publish")}
            unconfirmed={t("ops.save.unconfirmed")}
            submit={async () => {
              const result = await updateContent({
                kind: "quickLink",
                action: "toggle",
                id: row.id,
                expected: row,
              });
              return result.ok ? undefined : result.error;
            }}
          />
        </div>
        <div className="flex items-center">
          {compact && (
            <ContentEdit kind="quickLink" id={row.id} fields={quickFields(t, destinations, row)} />
          )}
          <AdminMoreActions
            items={[
              {
                key: "delete",
                label: t("common.delete"),
                danger: true,
                icon: <TrashIcon className="size-4" />,
                onClick: () => {
                  setError("");
                  setDeleting(true);
                },
              },
            ]}
          />
        </div>
      </div>
      {deleting && (
        <AdminModal
          open
          title={t("common.delete")}
          width={420}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          confirmLoading={pending}
          maskClosable={false}
          onCancel={() => {
            if (!pending) setDeleting(false);
          }}
          onOk={() => {
            startTransition(async () => {
              try {
                const result = await updateContent({
                  kind: "quickLink",
                  action: "delete",
                  id: row.id,
                  expected: row,
                });
                if (result.ok) setDeleting(false);
                else setError(result.error);
              } catch {
                setError(t("ops.save.unconfirmed"));
              }
            });
          }}
        >
          <p className="wrap-anywhere">{name}</p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
        </AdminModal>
      )}
    </article>
  );
}
