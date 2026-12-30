"use client";
import type { LocalizedContentTranslations } from "@/i18n/localized-content";

import { useState } from "react";
import { Button, Radio } from "antd";
import { ArrowTopRightOnSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import type { readHomeContent } from "@/modules/admin/content";
import {
  navigationSnapshot,
  sameNavigationDraft,
  type DraftNavigation,
} from "@/modules/admin/navigation-draft";
import { Result } from "@/lib/result";
import AdminModal from "@/components/admin/admin-modal";
import { AdminRowAction } from "@/components/admin/row-actions";
import SegmentedControl from "@/components/ui/segmented-control";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import BannerDestination from "./banner-destination";
import ProductItemsPicker from "./product-items-picker";
import ContentEdit from "./content-edit";
import InlineName from "./inline-name";
import { useVisualDraft, VisualDraftActions } from "./visual-draft";
import { updateContent } from "./actions";

type Data = Awaited<ReturnType<typeof readHomeContent>>;
type Destination = { value: string; label: string; parentId?: number };
type ProductOption = {
  value: string;
  label: string;
  pictureUrl?: string | null;
  price?: string;
  originalPrice?: string | null;
  description?: string | null;
};
let temporaryId = -1;
export default function NavigationVisualEditor({
  data,
  destinations,
}: {
  data: Data;
  destinations: Destination[];
}) {
  const t = useAdminT();
  const { draft, dirty, pending, blocked, awaitingRefresh, error, change, save, discard } =
    useVisualDraft({
      current: navigationSnapshot(data),
      same: sameNavigationDraft,
      discardMessage: t("home.discardNavDraft"),
      submit: ({ expected, draft }) =>
        updateContent({
          kind: "navDraft",
          action: "save",
          expected,
          draft,
          deletedIds: expected
            .filter((nav) => !draft.some((item) => item.id === nav.id))
            .map((nav) => nav.id),
        }),
    });
  const [selected, setSelected] = useState<number>();
  const active = draft.find((nav) => nav.id === selected) ?? draft[0];
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleting, setDeleting] = useState<DraftNavigation>();
  const [extraOptions, setExtraOptions] = useState<ProductOption[]>([]);
  const [alternate, setAlternate] = useState<Record<number, { href?: string; items?: number[] }>>(
    {},
  );
  const options = [
    ...data.productOptions.map((p) => ({
      value: String(p.id),
      label: p.name,
      pictureUrl: p.pictureUrl,
      price: p.price,
      originalPrice: p.originalPrice,
      description: p.description,
    })),
    ...extraOptions,
  ];
  const typeOptions = [
    { value: "products", label: t("home.productMenu") },
    { value: "link", label: t("home.navLink") },
  ];
  const activeMode = active?.href !== null ? "link" : "products";
  function edit(id: number, update: Partial<DraftNavigation>) {
    change((prev) => prev.map((nav) => (nav.id === id ? { ...nav, ...update } : nav)));
  }
  return (
    <section data-admin-collection-surface className="min-w-0 space-y-3">
      <VisualDraftActions
        targetId="home-nav-actions"
        dirty={dirty}
        pending={pending}
        blocked={blocked}
        awaitingRefresh={awaitingRefresh}
        onSave={() => {
          setAlternate({});
          save();
        }}
        onDiscard={() => setDiscardOpen(true)}
      />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <fieldset
        disabled={blocked}
        className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"
      >
        <div className="flex min-w-0 items-center justify-between gap-2 border-b border-neutral-200 pb-3">
          <div className="min-w-0 flex-1 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
            <SortableVideos
              videos={draft}
              visible={draft}
              resource="nav"
              grid
              onSave={async (_, after) => {
                change((prev) => after.map((id) => prev.find((nav) => nav.id === id)!));
                return { ok: true };
              }}
            >
              {(rows, disabled) => (
                <div className="flex min-w-max items-center gap-0.5">
                  {rows.map((nav) => (
                    <NavigationTab
                      key={nav.id}
                      nav={nav}
                      selected={nav.id === active?.id}
                      sortDisabled={disabled || blocked}
                      blocked={blocked}
                      select={() => setSelected(nav.id)}
                      rename={(name) => edit(nav.id, { name })}
                      translate={(name, translations) => edit(nav.id, { name, translations })}
                    />
                  ))}
                </div>
              )}
            </SortableVideos>
          </div>
          <ContentEdit
            kind="nav"
            label={t("home.addNav")}
            confirmText={t("common.confirm")}
            fields={[
              { name: "name", label: t("home.navName"), required: true },
              {
                name: "navMode",
                label: t("home.navType"),
                type: "radio",
                value: "products",
                options: typeOptions,
              },
            ]}
            trigger={(open) => (
              <Button
                className="shrink-0"
                icon={<PlusIcon className="size-4" />}
                aria-label={t("home.addNav")}
                disabled={blocked}
                onClick={open}
              >
                {t("common.addNew")}
              </Button>
            )}
            save={async (input) => {
              const value = input as {
                name: string;
                navMode: string;
                translations?: LocalizedContentTranslations;
              };
              const name = value.name.trim();
              if (!name) return Result.fail(t("ops.field.required", { field: t("home.navName") }));
              const id = temporaryId--;
              change((prev) => [
                ...prev,
                {
                  id,
                  name,
                  translations: value.translations,
                  href: value.navMode === "link" ? "" : null,
                  items: [],
                },
              ]);
              setSelected(id);
              return Result.ok<void>();
            }}
          />
        </div>
        {active ? (
          <section key={active.id} className="min-w-0 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <span className="text-sm font-medium">{t("home.navType")}</span>
                <SegmentedControl
                  as={Radio.Group}
                  aria-label={t("home.navType")}
                  optionType="button"
                  buttonStyle="solid"
                  value={activeMode}
                  options={typeOptions}
                  disabled={blocked}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next === activeMode) return;
                    const previous = alternate[active.id];
                    setAlternate((old) => ({
                      ...old,
                      [active.id]:
                        next === "link"
                          ? { ...old[active.id], items: active.items }
                          : { ...old[active.id], href: active.href ?? "" },
                    }));
                    edit(
                      active.id,
                      next === "link"
                        ? { href: previous?.href ?? "", items: [] }
                        : { href: null, items: previous?.items ?? [] },
                    );
                  }}
                />
              </div>
              <AdminRowAction
                label={t("common.delete") + " " + active.name}
                disabled={blocked}
                icon={<TrashIcon className="size-4" />}
                onClick={() => setDeleting(active)}
              />
            </div>
            {activeMode === "link" ? (
              <div className="min-w-0 rounded-xl border border-[var(--admin-border,#e5e5e5)] p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <ArrowTopRightOnSquareIcon className="size-4 text-[var(--admin-accent,#be4900)]" />
                  {t("home.linkUrl")}
                </div>
                <BannerDestination
                  value={active.href ?? ""}
                  options={destinations}
                  onChange={(href) => edit(active.id, { href: href.trim() })}
                  disabled={blocked}
                  inputClass="w-full"
                />
              </div>
            ) : (
              <ProductItemsPicker
                options={options}
                items={active.items.map(String)}
                typed={false}
                visual
                storefront
                storefrontLayout="navigation"
                storefrontHeader={
                  <h3 className="text-sm font-semibold">
                    {t("ops.category.related")}{" "}
                    <span className="text-xs font-normal text-neutral-500">
                      {active.items.length}/6
                    </span>
                  </h3>
                }
                limit={6}
                disabled={blocked}
                label={t("ops.category.related")}
                onSelectOption={(option) =>
                  setExtraOptions((prev) =>
                    prev.some((item) => item.value === option.value) ? prev : [...prev, option],
                  )
                }
                onChange={(items) => edit(active.id, { items: items.map(Number) })}
              />
            )}
          </section>
        ) : (
          <p role="status" className="py-16 text-center text-sm text-neutral-500">
            {t("home.noAssociations")}
          </p>
        )}
      </fieldset>
      {discardOpen && (
        <AdminModal
          open
          title={t("common.confirm")}
          onCancel={() => setDiscardOpen(false)}
          onOk={() => {
            discard();
            setAlternate({});
            setDiscardOpen(false);
          }}
        >
          <p>{t("home.discardNavDraft")}</p>
        </AdminModal>
      )}
      {deleting && (
        <AdminModal
          open
          title={t("common.delete") + " " + deleting.name}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          onCancel={() => setDeleting(undefined)}
          onOk={() => {
            change((prev) => prev.filter((nav) => nav.id !== deleting.id));
            setDeleting(undefined);
          }}
        >
          <p>{t("home.deleteNavConfirm", { products: deleting.items.length })}</p>
        </AdminModal>
      )}
    </section>
  );
}
function NavigationTab({
  nav,
  selected,
  sortDisabled,
  blocked,
  select,
  rename,
  translate,
}: {
  nav: DraftNavigation;
  selected: boolean;
  sortDisabled: boolean;
  blocked: boolean;
  select: () => void;
  rename: (name: string) => void;
  translate: (name: string, translations: LocalizedContentTranslations) => void;
}) {
  const t = useAdminT();
  const h = useVideoHandle({ id: nav.id, title: nav.name }, sortDisabled, undefined, true);
  return (
    <div
      ref={h.ref}
      style={h.style}
      className={
        "group inline-flex min-w-0 shrink-0 items-center rounded-lg [&>button:first-child]:size-5! [&_.admin-row-action]:size-5! [@media(hover:hover)]:[&>button:first-child]:opacity-0 hover:[&>button:first-child]:opacity-100 focus-within:[&>button:first-child]:opacity-100 " +
        (selected
          ? "bg-[var(--admin-active,#fff7ed)] text-[var(--admin-accent,#be4900)]"
          : "hover:bg-[var(--admin-hover,#f5f5f5)]")
      }
    >
      {h.handle}
      <InlineName
        value={nav.name}
        translations={nav.translations}
        onTranslations={translate}
        label={t("home.rename") + " " + nav.name}
        selected={selected}
        onSelect={select}
        onRename={rename}
        disabled={blocked}
      />
      {nav.href !== null && (
        <ArrowTopRightOnSquareIcon className="size-3 shrink-0 text-neutral-500" aria-hidden />
      )}
    </div>
  );
}
