"use client";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import type { ProductDetailItem } from "@/types/product";
import { presentationTemplates } from "@/modules/products/presentation";
import ImageListEditor from "@/components/admin/image-list-editor";
import Button from "@/components/ui/button";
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
  function set(
    patch: Partial<{ mode: "static" | "dynamic"; template: string; tabs: ProductDetailItem[] }>,
  ) {
    onChange({ mode, template, tabs, ...patch });
  }
  return (
    <section>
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
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium">{t("catalog.staticGroups")}</h3>
        <Button
          type="button"
          outlined
          size="small"
          disabled={tabs.length >= 20}
          className="w-auto"
          onClick={() =>
            set({ tabs: [...tabs, { name: t("catalog.defaultDetailGroup"), children: [] }] })
          }
        >
          {t("catalog.addGroup")}
        </Button>
      </div>
      {!tabs.length && (
        <p className="rounded-md bg-neutral-50 p-4 text-neutral-500">
          {t("catalog.noStaticDetails")}
        </p>
      )}
      {tabs.map((tab, i) => (
        <div key={i} className="mb-4 rounded-lg border border-neutral-200 p-4">
          <div className="flex items-end gap-3 mb-4">
            <label className="flex-1">
              {t("catalog.groupName")}
              <input
                required
                maxLength={50}
                value={tab.name}
                onChange={(e) => set({ tabs: tabs.with(i, { ...tab, name: e.target.value }) })}
              />
            </label>
            <button
              type="button"
              disabled={i === 0}
              onClick={() => set({ tabs: tabs.with(i, tabs[i - 1]).with(i - 1, tab) })}
            >
              {t("catalog.moveUp")}
            </button>
            <button
              type="button"
              disabled={i === tabs.length - 1}
              onClick={() => set({ tabs: tabs.with(i, tabs[i + 1]).with(i + 1, tab) })}
            >
              {t("catalog.moveDown")}
            </button>
            <button
              type="button"
              className="text-red-600"
              onClick={() => set({ tabs: tabs.filter((_, j) => j !== i) })}
            >
              {t("catalog.removeGroup")}
            </button>
          </div>
          <ImageListEditor
            images={tab.children}
            max={100}
            onChange={(children) => set({ tabs: tabs.with(i, { ...tab, children }) })}
          />
        </div>
      ))}
    </section>
  );
}
