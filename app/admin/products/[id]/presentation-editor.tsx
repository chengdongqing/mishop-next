"use client";
import type { ProductDetailItem } from "@/types/product";
import { presentationTemplates } from "@/modules/products/presentation";
import ImageListEditor from "@/components/admin/image-list-editor";
import Button from "@/components/ui/button";
export default function PresentationEditor({
  mode,
  staticOnly = false,
  template,
  tabs,
  onChange,
}: {
  staticOnly?: boolean;
  mode: "static" | "dynamic";
  template: string;
  tabs: ProductDetailItem[];
  onChange: (next: {
    mode: "static" | "dynamic";
    template: string;
    tabs: ProductDetailItem[];
  }) => void;
}) {
  function set(
    patch: Partial<{ mode: "static" | "dynamic"; template: string; tabs: ProductDetailItem[] }>,
  ) {
    onChange({ mode, template, tabs, ...patch });
  }
  return (
    <section>
      <h2 className="text-lg font-semibold">详情展示</h2>
      {!staticOnly && (
        <>
          {" "}
          <p className="my-3 text-neutral-500">
            静态详情由图片组成，动态详情从已注册的 React
            模板中选择。动态展示不改变商品规格或交易流程；静态内容可保留作备用。
          </p>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <label>
              展示方式
              <select
                value={mode}
                onChange={(e) => set({ mode: e.target.value === "dynamic" ? "dynamic" : "static" })}
              >
                <option value="static">静态图片</option>
                <option value="dynamic">动态展示模板</option>
              </select>
            </label>
            {mode === "dynamic" && (
              <label>
                动态模板
                <select
                  required
                  value={template}
                  onChange={(e) => set({ template: e.target.value })}
                >
                  <option value="">请选择</option>
                  {presentationTemplates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </>
      )}
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium">静态详情分组</h3>
        <Button
          type="button"
          outlined
          size="small"
          disabled={tabs.length >= 20}
          className="w-auto"
          onClick={() => set({ tabs: [...tabs, { name: "商品详情", children: [] }] })}
        >
          ＋ 添加分组
        </Button>
      </div>
      {!tabs.length && (
        <p className="rounded-md bg-neutral-50 p-4 text-neutral-500">
          还没有静态详情，可上传多张长图并调整顺序。
        </p>
      )}
      {tabs.map((tab, i) => (
        <div key={i} className="mb-4 rounded-lg border border-neutral-200 p-4">
          <div className="flex items-end gap-3 mb-4">
            <label className="flex-1">
              分组名称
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
              上移
            </button>
            <button
              type="button"
              disabled={i === tabs.length - 1}
              onClick={() => set({ tabs: tabs.with(i, tabs[i + 1]).with(i + 1, tab) })}
            >
              下移
            </button>
            <button
              type="button"
              className="text-red-600"
              onClick={() => set({ tabs: tabs.filter((_, j) => j !== i) })}
            >
              移除分组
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
