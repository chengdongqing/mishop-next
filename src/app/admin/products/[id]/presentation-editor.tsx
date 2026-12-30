"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import LocalizedTextInput from "@/components/admin/localized-text-input";
import RequiredMark, { LocalizedRequiredMark } from "@/components/admin/required-mark";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
} from "@/i18n/localized-content";
import SegmentedControl from "@/components/ui/segmented-control";
import { useAdminT } from "@/i18n/admin/client";
import type { DynamicProductTab, ProductDetailItem } from "@/types/product";
import { dynamicTemplateKey } from "@/modules/products/presentation";
import { AdminSortableList, AdminSortableItem } from "@/components/admin/sortable-list";
import ImageListEditor from "@/components/admin/image-list-editor";
import { Button, Radio, Tooltip } from "antd";
import { ArrowUpIcon, ArrowDownIcon, TrashIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import DynamicTabsEditor from "./dynamic-tabs-editor";
import PresentationPreview from "./presentation-preview";
import AddGroupButton from "./add-group-button";
import { primaryDynamicTab } from "@/modules/products/dynamic-tabs";
import DynamicPageModal from "./dynamic-page-modal";
import { useDynamicPageLibrary } from "./use-dynamic-page-library";
export default function PresentationEditor({
  mode,
  staticOnly = false,
  disabled = false,
  template,
  productName = "",
  tabs,
  dynamicTabs = [],
  adminUserId,
  canPublish = false,
  onChange,
}: {
  staticOnly?: boolean;
  disabled?: boolean;
  mode: "static" | "dynamic";
  template: string;
  productName?: string;
  tabs: ProductDetailItem[];
  dynamicTabs?: DynamicProductTab[];
  adminUserId?: number;
  canPublish?: boolean;
  onChange: (next: {
    mode: "static" | "dynamic";
    template: string;
    tabs: ProductDetailItem[];
    dynamicTabs?: DynamicProductTab[];
  }) => void;
}) {
  const t = useAdminT();
  const dynamic = !staticOnly && mode === "dynamic";
  const { library, mode: libraryMode } = useDynamicPageLibrary();
  const dynamicPages = library.items.filter((item) => item.published || libraryMode === "session");
  const [editing, setEditing] = useState<{ index: number; pageId?: number }>();
  const section = useRef<HTMLElement>(null);
  const [collapsedForDrag, setCollapsedForDrag] = useState(false);
  const activeDrag = useRef<{ id: string; originalScroll: number } | null>(null);
  const restore = useRef<{ id: string; top?: number; scroll?: number } | null>(null);
  const row = (id: string) =>
    Array.from(
      section.current?.querySelectorAll<HTMLElement>("[data-admin-sortable-id]") ?? [],
    ).find((el) => el.dataset.adminSortableId === id);
  function prepareGroupSort(id: string) {
    // A pending upload captures the current group in its asynchronous callback.
    // Do not move groups until those uploads have settled.
    if (tabs.length < 2 || section.current?.querySelector('[data-media-uploading="true"]'))
      return false;
    const active = row(id),
      position = active?.getBoundingClientRect().top;
    const scroll = document.scrollingElement;
    activeDrag.current = { id, originalScroll: scroll?.scrollTop ?? 0 };
    // Collapse all siblings before the sensor measures (same as category sort).
    // Hidden contents stay mounted, preserving unsaved URLs and upload state.
    flushSync(() => setCollapsedForDrag(true));
    if (active && scroll && position !== undefined)
      scroll.scrollTop += active.getBoundingClientRect().top - position;
    return true;
  }
  function finishGroupSort(moved: boolean) {
    const drag = activeDrag.current;
    activeDrag.current = null;
    if (!drag) return;
    restore.current = moved
      ? { id: drag.id, top: row(drag.id)?.getBoundingClientRect().top }
      : { id: drag.id, scroll: drag.originalScroll };
    setCollapsedForDrag(false);
  }
  useLayoutEffect(() => {
    if (collapsedForDrag || !restore.current) return;
    const anchor = restore.current;
    restore.current = null;
    const scroll = document.scrollingElement;
    if (!scroll) return;
    if (anchor.scroll !== undefined) scroll.scrollTop = anchor.scroll;
    else {
      const active = row(anchor.id);
      if (active && anchor.top !== undefined)
        scroll.scrollTop += active.getBoundingClientRect().top - anchor.top;
    }
  }, [collapsedForDrag]);
  function set(
    patch: Partial<{
      mode: "static" | "dynamic";
      template: string;
      tabs: ProductDetailItem[];
      dynamicTabs: DynamicProductTab[];
    }>,
  ) {
    onChange({ mode, template, tabs, dynamicTabs, ...patch });
  }
  return (
    <section
      ref={section}
      data-dynamic-library-mode={libraryMode}
      style={{ overflowAnchor: "none" }}
    >
      {!staticOnly && (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <AdminAntdProvider>
              <SegmentedControl
                as={Radio.Group}
                aria-label={t("catalog.presentationMode")}
                name="product-presentation-mode"
                optionType="button"
                buttonStyle="solid"
                value={mode}
                onChange={(event) => {
                  const value = event.target.value;
                  set({
                    mode: value === "dynamic" ? "dynamic" : "static",
                    ...(value === "dynamic" && !dynamicTabs.length
                      ? {
                          dynamicTabs: [
                            {
                              slug: "overview",
                              label: t("catalog.dynamicTabOverview"),
                              pageId: 0,
                            },
                            { slug: "specs", label: t("catalog.dynamicTabSpecs"), pageId: 0 },
                          ],
                          template: "",
                        }
                      : {}),
                  });
                }}
                disabled={disabled}
                options={[
                  { value: "static", label: t("catalog.staticImages") },
                  { value: "dynamic", label: t("catalog.dynamicTemplate") },
                ]}
              />
            </AdminAntdProvider>
            <PresentationPreview
              dynamic={dynamic}
              tabs={tabs}
              dynamicTabs={dynamicTabs}
              session={libraryMode === "session"}
              productName={productName}
            />
          </div>
          {dynamic && (
            <DynamicTabsEditor
              tabs={dynamicTabs}
              pages={dynamicPages}
              disabled={disabled}
              onOpen={
                canPublish || libraryMode === "session"
                  ? (index, pageId) => setEditing({ index, pageId })
                  : undefined
              }
              onChange={(next) => {
                if (!next.length) {
                  set({ dynamicTabs: [], mode: "static", template: "" });
                  return;
                }
                const primary = primaryDynamicTab(next);
                set({
                  dynamicTabs: next,
                  template: primary?.pageId ? dynamicTemplateKey(primary.pageId) : "",
                });
              }}
            />
          )}
          {editing && (
            <DynamicPageModal
              pageId={editing.pageId}
              adminUserId={adminUserId}
              onClose={() => setEditing(undefined)}
              onSaved={(id) => {
                const tab = dynamicTabs[editing.index];
                if (!tab) return;
                if (tab.pageId === id) return;
                const next = dynamicTabs.with(editing.index, { ...tab, pageId: id });
                set({
                  dynamicTabs: next,
                  template: primaryDynamicTab(next)?.pageId
                    ? dynamicTemplateKey(primaryDynamicTab(next)!.pageId)
                    : "",
                });
              }}
            />
          )}
        </>
      )}
      {/* Keep draft image URLs mounted while excluding inactive controls from form validation. */}
      <fieldset className="min-w-0" hidden={dynamic} disabled={dynamic}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-medium">{t("catalog.staticGroups")}</h3>
          <div className="flex items-center gap-2">
            {staticOnly && (
              <PresentationPreview
                dynamic={false}
                tabs={tabs}
                dynamicTabs={[]}
                session={false}
                productName={productName}
              />
            )}
          </div>
        </div>
        <div style={{ paddingBottom: collapsedForDrag ? "100dvh" : undefined }}>
          <AdminSortableList
            verticalOnly
            items={tabs}
            disabled={disabled}
            onChange={(tabs) => set({ tabs })}
            onSortPrepare={prepareGroupSort}
            onSortFinish={finishGroupSort}
          >
            {(ids) =>
              tabs.map((tab, i) => (
                <AdminSortableItem
                  key={ids[i]}
                  id={ids[i]}
                  disabled={disabled || tabs.length < 2}
                  translateOnly
                  label={t("catalog.dragGroup", { n: i + 1 })}
                  className="mb-3 rounded-md bg-[var(--admin-subtle)] px-3 py-2"
                >
                  {(handle) => (
                    <>
                      <div className="mb-4 flex flex-wrap items-end gap-3">
                        {handle}
                        <label className="flex-1">
                          {t("catalog.groupName")}
                          <LocalizedRequiredMark />
                          <LocalizedTextInput
                            label={t("catalog.groupName")}
                            required
                            maxLength={50}
                            translationMaxLength={120}
                            value={tab.name}
                            disabled={disabled}
                            translations={getLocalizedFieldTranslations(tab.translations, "name")}
                            onChange={(value, localized) =>
                              set({
                                tabs: tabs.with(i, {
                                  ...tab,
                                  name: value,
                                  translations: setLocalizedFieldTranslations(
                                    tab.translations,
                                    "name",
                                    localized,
                                  ),
                                }),
                              })
                            }
                          />
                        </label>
                        <AdminAntdProvider>
                          <Button
                            htmlType="button"
                            icon={
                              <ArrowUpIcon
                                className="size-4 pointer-events-none"
                                aria-hidden="true"
                              />
                            }
                            disabled={disabled || i === 0}
                            className="sr-only focus:not-sr-only shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            onClick={() =>
                              set({ tabs: tabs.with(i, tabs[i - 1]).with(i - 1, tab) })
                            }
                          >
                            {t("catalog.moveUp")}
                          </Button>
                          <Button
                            htmlType="button"
                            icon={
                              <ArrowDownIcon
                                className="size-4 pointer-events-none"
                                aria-hidden="true"
                              />
                            }
                            disabled={disabled || i === tabs.length - 1}
                            className="sr-only focus:not-sr-only shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            onClick={() =>
                              set({ tabs: tabs.with(i, tabs[i + 1]).with(i + 1, tab) })
                            }
                          >
                            {t("catalog.moveDown")}
                          </Button>
                          <Tooltip title={t("catalog.removeGroup")} mouseEnterDelay={0.1}>
                            <Button
                              htmlType="button"
                              type="text"
                              danger
                              aria-label={t("catalog.removeGroup")}
                              disabled={disabled}
                              icon={
                                <TrashIcon
                                  className="size-4 pointer-events-none"
                                  aria-hidden="true"
                                />
                              }
                              className="shrink-0 cursor-pointer disabled:cursor-not-allowed"
                              onClick={() => set({ tabs: tabs.filter((_, j) => j !== i) })}
                            />
                          </Tooltip>
                        </AdminAntdProvider>
                      </div>
                      <div hidden={collapsedForDrag} data-detail-group-content>
                        <p className="mb-2 text-sm">
                          {t("catalog.staticImages")}
                          <RequiredMark />
                        </p>
                        <ImageListEditor
                          images={tab.children}
                          max={100}
                          detailActions
                          disabled={disabled}
                          onChange={(children) => set({ tabs: tabs.with(i, { ...tab, children }) })}
                        />
                      </div>
                    </>
                  )}
                </AdminSortableItem>
              ))
            }
          </AdminSortableList>
        </div>
        <AddGroupButton
          label={t("catalog.addGroup")}
          disabled={disabled || tabs.length >= 20}
          onClick={() => {
            if (!disabled && tabs.length < 20)
              set({
                tabs: [...tabs, { name: t("catalog.defaultDetailGroup"), children: [] }],
              });
          }}
        />
      </fieldset>
    </section>
  );
}
