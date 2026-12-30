"use client";
import type { LocalizedContentTranslations } from "@/i18n/localized-content";

import { useState } from "react";
import { Button } from "antd";
import { Cog6ToothIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import type { readHomeContent } from "@/modules/admin/content";
import {
  floorSnapshot,
  sameFloorDraft,
  type DraftFloor,
  type DraftTab,
} from "@/modules/admin/floor-draft";
import { Result } from "@/lib/result";
import AdminModal from "@/components/admin/admin-modal";
import { AdminRowAction } from "@/components/admin/row-actions";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import ProductItemsPicker from "./product-items-picker";
import { updateContent } from "./actions";
import { FloorAds } from "./banner-list";
import ContentEdit, { type Field } from "./content-edit";
import InlineName from "./inline-name";
import { useHomeContentText } from "./content-language";
import { useVisualDraft, VisualDraftActions } from "./visual-draft";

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
const newDraftId = () => temporaryId--;

export default function FloorVisualEditor({
  data,
  destinations,
}: {
  data: Data;
  destinations: Destination[];
}) {
  const t = useAdminT();
  const {
    draft,
    dirty,
    pending,
    blocked,
    awaitingRefresh,
    error,
    change,
    save,
    discard: discardDraft,
  } = useVisualDraft({
    current: floorSnapshot(data),
    same: sameFloorDraft,
    discardMessage: t("home.discardFloorDraft"),
    submit: ({ expected, draft }) =>
      updateContent({
        kind: "floorDraft",
        action: "save",
        expected,
        draft,
        deletedFloorIds: expected
          .filter((floor) => !draft.some((item) => item.id === floor.id))
          .map((floor) => floor.id),
      }),
  });
  const [selected, setSelected] = useState<number>();
  const floor = draft.find((item) => item.id === selected) ?? draft[0];
  const [activeTabId, setActiveTabId] = useState<number>();
  const activeTab = floor?.tabs.find((tab) => tab.id === activeTabId) ?? floor?.tabs[0];
  const [extraOptions, setExtraOptions] = useState<ProductOption[]>([]);
  const options = [
    ...data.productOptions.map((product) => ({
      value: String(product.id),
      label: product.name,
      pictureUrl: product.pictureUrl,
      price: product.price,
      originalPrice: product.originalPrice,
      description: product.description,
    })),
    ...extraOptions,
  ];
  const [discard, setDiscard] = useState(false);
  const [deleteFloor, setDeleteFloor] = useState<DraftFloor>();
  const [deleteTab, setDeleteTab] = useState<{ floorId: number; tab: DraftTab }>();
  function changeFloor(id: number, updater: (value: DraftFloor) => DraftFloor) {
    change((prev) => prev.map((entry) => (entry.id === id ? updater(entry) : entry)));
  }
  const local = (callback: (input: Record<string, unknown>) => void) => async (input: unknown) => {
    callback(input as Record<string, unknown>);
    return Result.ok<void>();
  };
  const nameFields = (value?: string): Field[] => [
    { name: "name", label: t("home.floorName"), required: true, value },
  ];
  const tabFields = (tab?: DraftTab): Field[] => [
    { name: "name", label: t("home.tabTitle"), value: tab?.name, required: true },
    { name: "keyword", label: t("home.keyword"), value: tab?.keyword ?? "" },
  ];
  function remember(option: ProductOption) {
    setExtraOptions((prev) =>
      prev.some((item) => item.value === option.value) ? prev : [...prev, option],
    );
  }
  return (
    <section data-admin-collection-surface className="min-w-0 space-y-4">
      <VisualDraftActions
        targetId="home-floor-actions"
        dirty={dirty}
        pending={pending}
        blocked={blocked}
        awaitingRefresh={awaitingRefresh}
        onSave={save}
        onDiscard={() => setDiscard(true)}
      />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <fieldset
        disabled={blocked}
        className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(160px,192px)_minmax(0,1fr)]"
      >
        <aside className="self-start min-w-0 space-y-1 rounded-2xl border border-neutral-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <h3 className="text-sm font-semibold">{t("home.floors")}</h3>
            <ContentEdit
              kind="brick"
              confirmText={t("common.confirm")}
              fields={nameFields()}
              label={t("home.addFloor")}
              trigger={(open) => (
                <Button
                  size="small"
                  aria-label={t("home.addFloor")}
                  icon={<PlusIcon className="size-4" />}
                  disabled={blocked}
                  onClick={open}
                >
                  {t("common.addNew")}
                </Button>
              )}
              save={local((input) => {
                const id = newDraftId();
                change((prev) => [
                  ...prev,
                  {
                    id,
                    name: String(input.name).trim(),
                    translations: input.translations as LocalizedContentTranslations | undefined,
                    tabs: [],
                    ads: [],
                  },
                ]);
                setSelected(id);
              })}
            />
          </div>
          <SortableVideos
            videos={draft}
            visible={draft}
            resource="brick"
            onSave={async (_, after) => {
              change((prev) => after.map((id) => prev.find((item) => item.id === id)!));
              return { ok: true };
            }}
          >
            {(rows, disabled) => (
              <div className="space-y-1">
                {rows.map((item) => (
                  <FloorItem
                    key={item.id}
                    floor={item}
                    disabled={disabled || blocked}
                    selected={floor?.id === item.id}
                    onSelect={() => setSelected(item.id)}
                  />
                ))}
              </div>
            )}
          </SortableVideos>
        </aside>
        {floor ? (
          <div
            key={floor.id}
            className="min-w-0 space-y-4 rounded-2xl border border-neutral-200 bg-white p-4"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border,#e5e5e5)] pb-2">
              <div className="flex items-center gap-1 [&_.admin-row-action]:size-7!">
                <h2 className="text-lg font-semibold">
                  <InlineName
                    value={floor.name}
                    translations={floor.translations}
                    onTranslations={(name, translations) =>
                      changeFloor(floor.id, (entry) => ({ ...entry, name, translations }))
                    }
                    label={t("home.rename") + " " + floor.name}
                    disabled={blocked}
                    onRename={(name) => changeFloor(floor.id, (entry) => ({ ...entry, name }))}
                  />
                </h2>
                <AdminRowAction
                  label={t("common.delete") + " " + floor.name}
                  disabled={blocked}
                  icon={<TrashIcon className="size-4" />}
                  onClick={() => setDeleteFloor(floor)}
                />
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <SortableVideos
                  videos={floor.tabs}
                  visible={floor.tabs}
                  resource="tab"
                  grid
                  onSave={async (_, after) => {
                    changeFloor(floor.id, (entry) => ({
                      ...entry,
                      tabs: after.map((id) => entry.tabs.find((item) => item.id === id)!),
                    }));
                    return { ok: true };
                  }}
                >
                  {(rows, disabled) => (
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {rows.map((tab) => (
                        <FloorTab
                          key={tab.id}
                          tab={tab}
                          selected={tab.id === activeTab?.id}
                          disabled={disabled || blocked}
                          onSelect={() => setActiveTabId(tab.id)}
                          onRename={(name) =>
                            changeFloor(floor.id, (entry) => ({
                              ...entry,
                              tabs: entry.tabs.map((old) =>
                                old.id === tab.id ? { ...old, name } : old,
                              ),
                            }))
                          }
                          onTranslations={(name, translations) =>
                            changeFloor(floor.id, (entry) => ({
                              ...entry,
                              tabs: entry.tabs.map((old) =>
                                old.id === tab.id ? { ...old, name, translations } : old,
                              ),
                            }))
                          }
                          edit={
                            <ContentEdit
                              kind="tab"
                              id={tab.id}
                              confirmText={t("common.confirm")}
                              label={t("home.keyword")}
                              fields={[
                                { name: "keyword", label: t("home.keyword"), value: tab.keyword },
                              ]}
                              trigger={(open) => (
                                <AdminRowAction
                                  label={t("home.keyword") + " " + tab.name}
                                  icon={<Cog6ToothIcon className="size-4" />}
                                  onClick={open}
                                />
                              )}
                              save={local((input) =>
                                changeFloor(floor.id, (entry) => ({
                                  ...entry,
                                  tabs: entry.tabs.map((old) =>
                                    old.id === tab.id
                                      ? { ...old, keyword: String(input.keyword).trim() }
                                      : old,
                                  ),
                                })),
                              )}
                            />
                          }
                          onDelete={() => setDeleteTab({ floorId: floor.id, tab })}
                        />
                      ))}
                    </div>
                  )}
                </SortableVideos>
                {floor.tabs.length < 4 && (
                  <ContentEdit
                    kind="tab"
                    confirmText={t("common.confirm")}
                    parentId={floor.id}
                    label={t("home.addTab")}
                    fields={tabFields()}
                    trigger={(open) => (
                      <Button
                        icon={<PlusIcon className="size-4" />}
                        disabled={blocked}
                        onClick={open}
                      >
                        {t("common.addNew")}
                      </Button>
                    )}
                    save={local((input) => {
                      const id = newDraftId();
                      changeFloor(floor.id, (entry) => ({
                        ...entry,
                        tabs: [
                          ...entry.tabs,
                          {
                            id,
                            name: String(input.name).trim(),
                            translations: input.translations as
                              | LocalizedContentTranslations
                              | undefined,
                            keyword: String(input.keyword).trim(),
                            items: [],
                          },
                        ],
                      }));
                      setActiveTabId(id);
                    })}
                  />
                )}
              </div>
            </header>
            <div className="grid min-w-0 items-start gap-3 md:grid-cols-[minmax(126px,20%)_minmax(0,1fr)]">
              <FloorAds
                ads={floor.ads}
                floorId={floor.id}
                destinations={destinations}
                disabled={blocked}
                createId={() => newDraftId()}
                onChange={(ads) => changeFloor(floor.id, (entry) => ({ ...entry, ads }))}
              />
              {activeTab ? (
                <section key={activeTab.id} className="min-w-0 space-y-3">
                  <ProductItemsPicker
                    options={options}
                    items={activeTab.items.map(String)}
                    typed={false}
                    visual
                    storefront
                    storefrontHeader={
                      <div className="min-w-0 shrink-0">
                        <h3 className="text-sm font-semibold">
                          {t("ops.category.related")}{" "}
                          <span className="text-xs font-normal text-neutral-500">
                            {activeTab.items.length}/8
                          </span>
                        </h3>
                        {activeTab.keyword && (
                          <p className="truncate text-xs text-neutral-500">
                            {t("home.keyword")}: {activeTab.keyword}
                          </p>
                        )}
                      </div>
                    }
                    limit={8}
                    disabled={blocked}
                    label={t("ops.category.related")}
                    onSelectOption={remember}
                    onChange={(items) =>
                      changeFloor(floor.id, (entry) => ({
                        ...entry,
                        tabs: entry.tabs.map((tab) =>
                          tab.id === activeTab.id ? { ...tab, items: items.map(Number) } : tab,
                        ),
                      }))
                    }
                  />
                </section>
              ) : (
                <p
                  role="status"
                  className="rounded-xl border border-dashed border-neutral-500/20 py-16 text-center text-sm text-neutral-500"
                >
                  {t("home.noTabs")}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-sm text-neutral-500">
            {t("home.noFloor")}
          </p>
        )}
      </fieldset>
      {discard && (
        <AdminModal
          open
          title={t("common.confirm")}
          onCancel={() => setDiscard(false)}
          onOk={() => {
            discardDraft();
            setDiscard(false);
          }}
        >
          <p>{t("home.discardFloorDraft")}</p>
        </AdminModal>
      )}
      {deleteFloor && (
        <AdminModal
          open
          title={t("common.delete") + " " + deleteFloor.name}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          onCancel={() => setDeleteFloor(undefined)}
          onOk={() => {
            change((prev) => prev.filter((floor) => floor.id !== deleteFloor.id));
            setDeleteFloor(undefined);
          }}
        >
          <p>
            {t("home.deleteFloorConfirm", {
              tabs: deleteFloor.tabs.length,
              products: deleteFloor.tabs.reduce((n, tab) => n + tab.items.length, 0),
              ads: deleteFloor.ads.length,
            })}
          </p>
        </AdminModal>
      )}
      {deleteTab && (
        <AdminModal
          open
          title={t("common.delete")}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          onCancel={() => setDeleteTab(undefined)}
          onOk={() => {
            changeFloor(deleteTab.floorId, (entry) => ({
              ...entry,
              tabs: entry.tabs.filter((tab) => tab.id !== deleteTab.tab.id),
            }));
            setDeleteTab(undefined);
          }}
        >
          <p>
            {deleteTab.tab.name} · {t("home.relatedCount", { n: deleteTab.tab.items.length })}
          </p>
        </AdminModal>
      )}
    </section>
  );
}

function FloorItem({
  floor,
  selected,
  disabled,
  onSelect,
}: {
  floor: DraftFloor;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const title = useHomeContentText()(floor.name, floor.translations, "name");
  const h = useVideoHandle({ id: floor.id, title: floor.name }, disabled, undefined, true);
  return (
    <div
      ref={h.ref}
      style={h.style}
      className={
        "min-w-0 rounded-xl " +
        (selected
          ? "bg-[var(--admin-active,#fff7ed)] text-[var(--admin-accent,#be4900)]"
          : "hover:bg-[var(--admin-hover,#f5f5f5)]")
      }
    >
      <div className="flex min-w-0 items-center gap-1 px-1 py-0.5 [&>button:first-child]:size-7!">
        {h.handle}
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className="min-w-0 flex-1 cursor-pointer rounded-lg px-1 py-2 text-start focus-visible:outline-2"
        >
          <span className="block truncate text-sm font-semibold">{title}</span>
        </button>
      </div>
    </div>
  );
}
function FloorTab({
  tab,
  selected,
  disabled,
  onSelect,
  onRename,
  onTranslations,
  edit,
  onDelete,
}: {
  tab: DraftTab;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
  onTranslations: (name: string, translations: LocalizedContentTranslations) => void;
  edit: React.ReactNode;
  onDelete: () => void;
}) {
  const t = useAdminT();
  const h = useVideoHandle({ id: tab.id, title: tab.name }, disabled, undefined, true);
  return (
    <div
      ref={h.ref}
      style={h.style}
      className={
        "group flex items-center rounded-lg [&>button:first-child]:size-6! [&_.admin-row-action]:size-6! [@media(hover:hover)]:[&>button:first-child]:opacity-0 hover:[&>button:first-child]:opacity-100 focus-within:[&>button:first-child]:opacity-100 " +
        (selected
          ? "bg-[var(--admin-active,#fff7ed)] text-[var(--admin-accent,#be4900)]"
          : "hover:bg-[var(--admin-hover,#f5f5f5)]")
      }
    >
      {h.handle}
      <InlineName
        value={tab.name}
        translations={tab.translations}
        onTranslations={onTranslations}
        label={t("home.rename") + " " + tab.name}
        selected={selected}
        onSelect={onSelect}
        onRename={onRename}
      />
      <span className="flex items-center [@media(hover:hover)]:absolute [@media(hover:hover)]:top-full [@media(hover:hover)]:end-0 [@media(hover:hover)]:z-20 [@media(hover:hover)]:rounded-md [@media(hover:hover)]:bg-[var(--admin-surface,#fff)] [@media(hover:hover)]:shadow-sm [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto">
        {edit}
        <AdminRowAction
          label={t("common.delete") + " " + tab.name}
          icon={<TrashIcon className="size-4" />}
          onClick={onDelete}
        />
      </span>
    </div>
  );
}
