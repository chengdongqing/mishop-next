"use client";
import type { LocalizedContentTranslations } from "@/i18n/localized-content";

import { useState } from "react";
import { Button } from "antd";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import type { readHomeContent } from "@/modules/admin/content";
import {
  heroSnapshot,
  heroItemKey,
  sameHeroDraft,
  type DraftHeroCategory,
} from "@/modules/admin/hero-draft";
import { Result } from "@/lib/result";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import AdminModal from "@/components/admin/admin-modal";
import { AdminRowAction } from "@/components/admin/row-actions";
import ProductItemsPicker from "./product-items-picker";
import { updateContent } from "./actions";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import ContentEdit from "./content-edit";
import InlineName from "./inline-name";
import { useVisualDraft, VisualDraftActions } from "./visual-draft";

type Data = Awaited<ReturnType<typeof readHomeContent>>;
type Option = { value: string; label: string; parentId?: number; pictureUrl?: string | null };
let temporaryId = -1;
const asItems = (items: string[]) =>
  items.map((item) => {
    const [type, id] = item.split(":");
    return { type: type as LayoutHeroCategoryItemType, id: Number(id) };
  });

export default function HeroVisualEditor({ data }: { data: Data }) {
  const t = useAdminT();
  const { draft, dirty, pending, blocked, awaitingRefresh, error, change, save, discard } =
    useVisualDraft({
      current: heroSnapshot(data),
      same: sameHeroDraft,
      discardMessage: t("home.discardHeroDraft"),
      submit: ({ expected, draft }) =>
        updateContent({
          kind: "heroDraft",
          action: "save",
          expected,
          draft,
          deletedIds: expected
            .filter((row) => !draft.some((item) => item.id === row.id))
            .map((row) => row.id),
        }),
    });
  const [selected, setSelected] = useState<number>();
  const row = draft.find((item) => item.id === selected) ?? draft[0];
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleting, setDeleting] = useState<DraftHeroCategory>();
  const [extraOptions, setExtraOptions] = useState<Option[]>([]);
  const options = [
    ...data.productOptions.map((p) => ({
      value: "product:" + p.id,
      label: p.name,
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
    ...extraOptions,
  ];
  function edit(id: number, value: Partial<DraftHeroCategory>) {
    change((prev) => prev.map((item) => (item.id === id ? { ...item, ...value } : item)));
  }
  return (
    <section data-admin-collection-surface className="min-w-0 space-y-3">
      <VisualDraftActions
        targetId="home-hero-actions"
        dirty={dirty}
        pending={pending}
        blocked={blocked}
        awaitingRefresh={awaitingRefresh}
        onSave={save}
        onDiscard={() => setDiscardOpen(true)}
      />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <fieldset
        disabled={blocked}
        className="grid min-w-0 gap-4 lg:grid-cols-[minmax(180px,240px)_minmax(0,1fr)]"
      >
        <section className="self-start rounded-2xl border border-neutral-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2 px-2 pb-3">
            <h2 className="text-sm font-semibold">{t("home.heroCategories")}</h2>
            <ContentEdit
              kind="hero"
              label={t("home.addCategory")}
              confirmText={t("common.confirm")}
              fields={[{ name: "name", label: t("home.entryName"), required: true }]}
              trigger={(open) => (
                <Button
                  size="small"
                  icon={<PlusIcon className="size-4" />}
                  disabled={blocked || draft.length >= 10}
                  title={draft.length >= 10 ? t("home.heroLimit") : t("home.addCategory")}
                  aria-label={t("home.addCategory")}
                  onClick={open}
                >
                  {t("common.addNew")}
                </Button>
              )}
              save={async (input) => {
                if (draft.length >= 10) return Result.fail(t("home.heroLimit"));
                const value = input as {
                  name: string;
                  translations?: LocalizedContentTranslations;
                };
                const name = value.name.trim();
                if (!name)
                  return Result.fail(t("ops.field.required", { field: t("home.entryName") }));
                const id = temporaryId--;
                change((prev) => [
                  ...prev,
                  { id, name, translations: value.translations, items: [] },
                ]);
                setSelected(id);
                return Result.ok<void>();
              }}
            />
          </div>
          <SortableVideos
            videos={draft}
            visible={draft}
            resource="hero"
            onSave={async (_, after) => {
              change((prev) => after.map((id) => prev.find((item) => item.id === id)!));
              return { ok: true };
            }}
          >
            {(rows, disabled) => (
              <div className="space-y-1">
                {rows.map((category) => (
                  <CategoryButton
                    key={category.id}
                    category={category}
                    selected={row?.id === category.id}
                    disabled={disabled || blocked}
                    blocked={blocked}
                    select={() => setSelected(category.id)}
                    rename={(name) => edit(category.id, { name })}
                    translate={(name, translations) => edit(category.id, { name, translations })}
                  />
                ))}
              </div>
            )}
          </SortableVideos>
        </section>
        {row ? (
          <section
            key={row.id}
            className="min-w-0 space-y-4 rounded-2xl border border-neutral-200 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
              <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold">
                <InlineName
                  value={row.name}
                  translations={row.translations}
                  onTranslations={(name, translations) => edit(row.id, { name, translations })}
                  label={t("home.rename") + " " + t("home.entryName") + " " + row.name}
                  disabled={blocked}
                  onRename={(name) => edit(row.id, { name })}
                />
              </h2>
              <AdminRowAction
                label={t("common.delete") + " " + row.name}
                icon={<TrashIcon className="size-4" />}
                disabled={blocked}
                onClick={() => setDeleting(row)}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t("home.related")}</h3>
              <span className="text-xs tabular-nums text-neutral-500">{row.items.length}/24</span>
            </div>
            <ProductItemsPicker
              options={options}
              items={row.items.map(heroItemKey)}
              typed
              visual
              limit={24}
              disabled={blocked}
              label={t("home.related")}
              onSelectOption={(option) =>
                setExtraOptions((prev) =>
                  prev.some((item) => item.value === option.value) ? prev : [...prev, option],
                )
              }
              onChange={(items) => edit(row.id, { items: asItems(items) })}
            />
          </section>
        ) : (
          <div
            role="status"
            className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-neutral-200 text-sm text-neutral-500"
          >
            {t("home.noAssociations")}
          </div>
        )}
      </fieldset>
      {discardOpen && (
        <AdminModal
          open
          title={t("common.confirm")}
          onCancel={() => setDiscardOpen(false)}
          onOk={() => {
            discard();
            setDiscardOpen(false);
          }}
        >
          <p>{t("home.discardHeroDraft")}</p>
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
            change((prev) => prev.filter((item) => item.id !== deleting.id));
            setDeleting(undefined);
          }}
        >
          <p>{t("home.deleteHeroConfirm", { items: deleting.items.length })}</p>
        </AdminModal>
      )}
    </section>
  );
}
function CategoryButton({
  category,
  selected,
  disabled,
  blocked,
  select,
  rename,
  translate,
}: {
  category: DraftHeroCategory;
  selected: boolean;
  disabled: boolean;
  blocked: boolean;
  select: () => void;
  rename: (name: string) => void;
  translate: (name: string, translations: LocalizedContentTranslations) => void;
}) {
  const t = useAdminT();
  const h = useVideoHandle(
    { id: category.id, title: category.name },
    disabled,
    t("home.dragAssociation"),
    true,
  );
  return (
    <div
      ref={h.ref}
      style={h.style}
      className={`flex min-w-0 items-center gap-1 rounded-xl pe-1 ${selected ? "bg-orange-50 text-orange-800" : "hover:bg-neutral-50"}`}
    >
      {h.handle}
      <InlineName
        value={category.name}
        translations={category.translations}
        onTranslations={translate}
        label={t("home.rename") + " " + category.name}
        selected={selected}
        disabled={blocked}
        onSelect={select}
        onRename={rename}
        fill
        details={
          <span className="mt-1 block text-xs text-neutral-500">
            {t("home.relatedCount", { n: category.items.length })}
          </span>
        }
      />
    </div>
  );
}
