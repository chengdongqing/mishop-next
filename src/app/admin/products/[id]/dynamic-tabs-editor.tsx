"use client";
import { Button, Tooltip } from "antd";
import { useLayoutEffect, useRef } from "react";
import { PlusIcon, TrashIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import { FormInput } from "@/components/ui/form-fields";
import RequiredMark, { LocalizedRequiredMark } from "@/components/admin/required-mark";
import LocalizedTextInput from "@/components/admin/localized-text-input";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
} from "@/i18n/localized-content";
import PageSelect from "../dynamic-details/page-select";
import AddGroupButton from "./add-group-button";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { AdminSortableItem, AdminSortableList } from "@/components/admin/sortable-list";
import { useAdminT } from "@/i18n/admin/client";
import {
  MAX_DYNAMIC_TABS,
  allocateDynamicTabSlug,
  validDynamicTabSlug,
  dynamicTabPath,
  dynamicTabSlugFromPath,
} from "@/modules/products/dynamic-tabs";
import type { DynamicProductTab } from "@/types/product";
import type { DynamicPageSummary } from "@/modules/admin/dynamic-page/contracts";
export default function DynamicTabsEditor({
  tabs,
  pages,
  disabled,
  onChange,
  onOpen,
}: {
  tabs: DynamicProductTab[];
  pages: DynamicPageSummary[];
  disabled: boolean;
  onChange: (tabs: DynamicProductTab[]) => void;
  onOpen?: (index: number, pageId?: number) => void;
}) {
  const t = useAdminT();
  const patch = (i: number, patch: Partial<DynamicProductTab>) =>
    onChange(tabs.with(i, { ...tabs[i], ...patch }));
  function pathError(tab: DynamicProductTab, i: number) {
    return !validDynamicTabSlug(tab.slug)
      ? t("catalog.dynamicTabPathInvalid")
      : tabs.some((other, j) => j !== i && other.slug === tab.slug)
        ? t("catalog.dynamicTabPathDuplicate")
        : undefined;
  }
  function add() {
    const slug = allocateDynamicTabSlug(
      tabs,
      tabs.length === 1 && tabs[0].slug === "overview" ? "specs" : undefined,
    );
    onChange([
      ...tabs,
      {
        slug,
        label:
          slug === "overview"
            ? t("catalog.dynamicTabOverview")
            : slug === "specs"
              ? t("catalog.dynamicTabSpecs")
              : t("catalog.dynamicTabDefault"),
        pageId: 0,
      },
    ]);
  }
  return (
    <section data-editor-flat="" className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-medium">{t("catalog.dynamicTabs")}</h3>
      </div>
      <AdminSortableList verticalOnly items={tabs} disabled={disabled} onChange={onChange}>
        {(ids) =>
          tabs.map((tab, i) => (
            <AdminSortableItem
              key={ids[i]}
              id={ids[i]}
              label={t("catalog.dragGroup", { n: i + 1 })}
              translateOnly
              disabled={disabled || tabs.length < 2}
              className="mb-3 rounded-md bg-[var(--admin-subtle)] px-3 py-2"
            >
              {(handle) => (
                <div
                  data-dynamic-tab-row=""
                  data-dynamic-tab-slot={tab.slug}
                  className="flex items-center gap-3"
                >
                  <div
                    data-dynamic-tab-handle=""
                    className="flex shrink-0 self-center items-center"
                  >
                    {handle}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
                    <label className="min-w-[112px] max-w-[180px] flex-[1_1_144px]">
                      {t("catalog.dynamicTabLabel")}
                      <LocalizedRequiredMark />
                      <LocalizedTextInput
                        label={t("catalog.dynamicTabLabel")}
                        required
                        maxLength={50}
                        translationMaxLength={120}
                        disabled={disabled}
                        value={tab.label}
                        translations={getLocalizedFieldTranslations(tab.translations, "label")}
                        onChange={(label, localized) =>
                          patch(i, {
                            label,
                            translations: setLocalizedFieldTranslations(
                              tab.translations,
                              "label",
                              localized,
                            ),
                          })
                        }
                      />
                    </label>
                    <DynamicTabPathInput
                      value={tab.slug}
                      disabled={disabled}
                      error={pathError(tab, i)}
                      onChange={(slug) => patch(i, { slug })}
                    />
                    <label className="min-w-[200px] max-w-[320px] flex-[2_1_240px]">
                      {t("catalog.dynamicTemplateShort")}
                      <RequiredMark />
                      <PageSelect
                        className="mt-1.5 w-full"
                        pages={pages}
                        disabled={disabled}
                        value={tab.pageId}
                        onChange={(pageId) => patch(i, { pageId })}
                      />
                    </label>
                    <AdminAntdProvider>
                      <div className="flex shrink-0 items-center gap-1">
                        {onOpen && (
                          <>
                            <Tooltip title={t("catalog.dynamicNew")}>
                              <Button
                                htmlType="button"
                                aria-label={t("catalog.dynamicNew")}
                                icon={<PlusIcon className="size-4" />}
                                disabled={disabled}
                                onClick={() => onOpen(i)}
                              />
                            </Tooltip>
                            <Tooltip title={t("catalog.dynamicPageEditor")}>
                              <Button
                                htmlType="button"
                                aria-label={t("catalog.dynamicPageEditor")}
                                disabled={disabled || !tab.pageId}
                                icon={<PencilSquareIcon className="size-4" />}
                                onClick={() => onOpen(i, tab.pageId)}
                              />
                            </Tooltip>
                          </>
                        )}
                        <Tooltip title={t("catalog.removeGroup")}>
                          <Button
                            htmlType="button"
                            type="text"
                            danger
                            aria-label={t("catalog.removeGroup")}
                            disabled={disabled}
                            icon={<TrashIcon className="size-4" />}
                            onClick={() => onChange(tabs.filter((_, j) => j !== i))}
                          />
                        </Tooltip>
                      </div>
                    </AdminAntdProvider>
                  </div>
                </div>
              )}
            </AdminSortableItem>
          ))
        }
      </AdminSortableList>
      <AddGroupButton
        label={t("catalog.dynamicTabAdd")}
        disabled={disabled || tabs.length >= MAX_DYNAMIC_TABS}
        onClick={add}
      />
    </section>
  );
}

function DynamicTabPathInput({
  value,
  disabled,
  error,
  onChange,
}: {
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (slug: string) => void;
}) {
  const t = useAdminT();
  const input = useRef<HTMLInputElement>(null);
  // Duplicate validation can change when a sibling row is edited. Set the DOM
  // message after every affected render rather than relying on antd remounting
  // or reinvoking an unstable ref callback.
  useLayoutEffect(() => {
    input.current?.setCustomValidity(error ?? "");
  }, [error]);
  return (
    <label className="min-w-[140px] flex-1">
      {t("catalog.dynamicTabPath")}
      <RequiredMark />
      <AdminAntdProvider>
        <Tooltip title={error ?? t("catalog.dynamicTabPathHint")}>
          <FormInput
            ref={input}
            aria-label={t("catalog.dynamicTabPath")}
            data-dynamic-tab-path=""
            required
            dir="ltr"
            maxLength={65}
            disabled={disabled}
            value={dynamicTabPath(value) || "/"}
            aria-invalid={!!error || undefined}
            status={error ? "error" : undefined}
            onChange={(e) => onChange(dynamicTabSlugFromPath(e.target.value))}
          />
        </Tooltip>
      </AdminAntdProvider>
    </label>
  );
}
