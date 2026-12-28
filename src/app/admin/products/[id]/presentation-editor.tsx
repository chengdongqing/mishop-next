"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FormInput } from "@/components/ui/form-fields";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import type { ProductDetailItem } from "@/types/product";
import { presentationTemplates } from "@/modules/products/presentation";
import { AdminSortableList, AdminSortableItem } from "@/components/admin/sortable-list";
import ImageListEditor from "@/components/admin/image-list-editor";
import { Button } from "antd";
import { PlusIcon, ArrowUpIcon, ArrowDownIcon, TrashIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
export default function PresentationEditor({
  mode,
  staticOnly = false,
  disabled = false,
  template,
  tabs,
  onChange,
}: {
  staticOnly?: boolean;
  disabled?: boolean;
  mode: "static" | "dynamic";
  template: string;
  tabs: ProductDetailItem[];
  onChange: (next: {
    mode: "static" | "dynamic";
    template: string;
    tabs: ProductDetailItem[];
  }) => void;
}) {
  const t = useAdminT();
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
    patch: Partial<{ mode: "static" | "dynamic"; template: string; tabs: ProductDetailItem[] }>,
  ) {
    onChange({ mode, template, tabs, ...patch });
  }
  return (
    <section ref={section} style={{ overflowAnchor: "none" }}>
      <h2 className="text-lg font-semibold">{t("catalog.presentation")}</h2>
      {!staticOnly && (
        <>
          {" "}
          <p className="my-3 text-neutral-500">{t("catalog.presentationNote")}</p>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <label>
              {t("catalog.presentationMode")}
              <AdminSelect
                className="mt-1.5 w-full"
                label={t("catalog.presentationMode")}
                value={mode}
                onChange={(value) => set({ mode: value === "dynamic" ? "dynamic" : "static" })}
                disabled={disabled}
                options={[
                  { value: "static", label: t("catalog.staticImages") },
                  { value: "dynamic", label: t("catalog.dynamicTemplate") },
                ]}
              />
            </label>
            {mode === "dynamic" && (
              <label>
                {t("catalog.dynamicTemplateShort")}
                <AdminSelect
                  className="mt-1.5 w-full"
                  label={t("catalog.dynamicTemplateShort")}
                  required
                  value={template}
                  disabled={disabled}
                  placeholder={t("catalog.choose")}
                  onChange={(value) => set({ template: value })}
                  options={presentationTemplates.map((template) => ({
                    value: template.key,
                    label: template.name,
                  }))}
                />
              </label>
            )}
          </div>
        </>
      )}
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-medium">{t("catalog.staticGroups")}</h3>
        <AdminAntdProvider>
          <Button
            htmlType="button"
            color="primary"
            variant="outlined"
            size="small"
            icon={<PlusIcon className="size-4" aria-hidden="true" />}
            disabled={disabled || tabs.length >= 20}
            className="shrink-0"
            onClick={() => {
              if (!disabled && tabs.length < 20)
                set({ tabs: [...tabs, { name: t("catalog.defaultDetailGroup"), children: [] }] });
            }}
          >
            {t("catalog.addGroup")}
          </Button>
        </AdminAntdProvider>
      </div>
      {!tabs.length && (
        <p className="rounded-md bg-[var(--admin-subtle)] p-4 text-[var(--admin-muted)]">
          {t("catalog.noStaticDetails")}
        </p>
      )}
      <div style={{ paddingBottom: collapsedForDrag ? "100dvh" : undefined }}>
        <AdminSortableList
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
                className="mb-4 rounded-lg border border-[var(--admin-border)] p-4"
              >
                {(handle) => (
                  <>
                    <div className="mb-4 flex flex-wrap items-end gap-3">
                      {handle}
                      <label className="flex-1">
                        {t("catalog.groupName")}
                        <FormInput
                          required
                          maxLength={50}
                          value={tab.name}
                          disabled={disabled}
                          onChange={(e) =>
                            set({ tabs: tabs.with(i, { ...tab, name: e.target.value }) })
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
                          onClick={() => set({ tabs: tabs.with(i, tabs[i - 1]).with(i - 1, tab) })}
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
                          onClick={() => set({ tabs: tabs.with(i, tabs[i + 1]).with(i + 1, tab) })}
                        >
                          {t("catalog.moveDown")}
                        </Button>
                        <Button
                          htmlType="button"
                          type="text"
                          danger
                          disabled={disabled}
                          icon={
                            <TrashIcon className="size-4 pointer-events-none" aria-hidden="true" />
                          }
                          className="shrink-0 cursor-pointer disabled:cursor-not-allowed"
                          onClick={() => set({ tabs: tabs.filter((_, j) => j !== i) })}
                        >
                          {t("catalog.removeGroup")}
                        </Button>
                      </AdminAntdProvider>
                    </div>
                    <div hidden={collapsedForDrag} data-detail-group-content>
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
    </section>
  );
}
