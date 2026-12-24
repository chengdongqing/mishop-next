"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import { previewCatalogDraft } from "../../actions";
import { parseMiProductResponse } from "@/modules/products/mi-product-response";
import Editor, { type ImportModel } from "../[id]/editor";
import type { ImportedProduct } from "@/modules/products/static-import";

export default function ImportForm({
  categories,
  labels,
}: Pick<ImportModel, "categories" | "labels">) {
  const router = useRouter();
  const [pending, start] = useTransition(),
    [error, setError] = useState(""),
    [draft, setDraft] = useState<ImportedProduct>(),
    [raw, setRaw] = useState("");
  function load(text = raw) {
    if (pending) return;
    setError("");
    if (!text.trim()) {
      setError("请粘贴官网商品 JSON 内容，或选择 JSON 文件");
      return;
    }
    if (text.length > 8 * 1024 * 1024) {
      setError("商品 JSON 超过 8 MB，请确认只包含一个商品响应");
      return;
    }
    let input: unknown;
    try {
      input = JSON.parse(text);
    } catch {
      setError("不是有效 JSON，请复制完整的官网响应内容");
      return;
    }
    const mapped = parseMiProductResponse(input);
    if (!mapped.ok) {
      setError(mapped.error);
      return;
    }
    start(async () => {
      try {
        const result = await previewCatalogDraft(mapped.data);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setRaw("");
        setDraft(result.data);
      } catch {
        setError("未能读取商品资料，请稍后重试");
      }
    });
  }
  if (draft) {
    const categoryId = categories.some((c) => c.id === draft.categoryId) ? draft.categoryId : 0;
    return (
      <>
        {!draft.variants.length && (
          <p
            role="status"
            className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
          >
            官网未提供可直接读取的完整 SKU 与价格。缺失字段保持空白，核对并补齐后才能上架。
          </p>
        )}
        <Editor
          model={{
            source: draft.importSource,
            canEdit: true,
            canPublish: false,
            categories,
            labels,
            onCreated: (id) => router.replace("/admin/products/" + id),
            snapshot: {
              name: draft.name,
              slug: draft.slug ?? null,
              description: draft.description,
              categoryId,
              pictureUrl: draft.pictureUrl,
              enabled: false,
              labelIds: draft.labelIds.filter((id) =>
                labels.some((label) => label.id === id && label.categoryId === categoryId),
              ),
              detailMode: "static",
              detailTemplate: null,
              staticDetails: draft.staticDetails ?? null,
              variants: draft.variants.map((v) => ({
                name: v.name,
                attributes: v.attributes,
                price: v.price,
                originalPrice: v.originalPrice,
                costPrice: null,
                stocks: 0,
                limits: v.limits,
                pictureUrl: v.pictureUrl || draft.pictureUrl,
                gallery: v.gallery ?? [],
              })),
            },
          }}
        />
      </>
    );
  }
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">导入小米官网商品</h1>
      <p className="mt-2 text-sm text-neutral-600">
        粘贴官网商品接口返回的原始 JSON，或选择保存的 JSON 文件。自动识别商品名称、简介、SKU
        规格、价格和图片，审核后保存为下架草稿。
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
        className="mt-6 space-y-4"
      >
        <label className="block text-sm font-medium">
          原始商品 JSON
          <textarea
            rows={12}
            className="mt-2 block w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-xs focus:border-primary"
            placeholder='粘贴完整 JSON 响应，例如 {"code":200,"data":{...}}'
            value={raw}
            disabled={pending}
            onChange={(event) => {
              setRaw(event.target.value);
              setError("");
            }}
          />
        </label>
        <div className="flex items-center justify-between gap-3">
          <label className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50 focus-within:ring-2">
            选择 JSON 文件
            <input
              type="file"
              accept=".json,.txt,application/json,text/plain"
              className="sr-only"
              disabled={pending}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > 8 * 1024 * 1024) {
                  setError("文件不能超过 8 MB");
                  return;
                }
                try {
                  const text = await file.text();
                  load(text);
                } catch {
                  setError("未能读取该文件");
                }
              }}
            />
          </label>
          <Button type="submit" loading={pending} className="w-auto px-5">
            解析并审核商品
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
