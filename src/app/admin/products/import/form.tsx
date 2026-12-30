"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import { previewCatalogDraft } from "../../actions";
import { parseMiProductResponse } from "@/modules/products/mi-product-response";
import Editor, { type ImportModel } from "../[id]/editor";
import type { ImportedProduct } from "@/modules/products/static-import";

export default function ImportForm({
  loading = false,
  categories,
  labels,
}: Pick<ImportModel, "categories" | "labels"> & { loading?: boolean }) {
  const t = useAdminT();
  const router = useRouter();
  const [pending, start] = useTransition(),
    [error, setError] = useState(""),
    [draft, setDraft] = useState<ImportedProduct>(),
    [raw, setRaw] = useState("");
  function load(text = raw) {
    if (loading || pending) return;
    setError("");
    if (!text.trim()) {
      setError(t("catalog.importNeedJson"));
      return;
    }
    if (text.length > 8 * 1024 * 1024) {
      setError(t("catalog.importLimit"));
      return;
    }
    const value = text.trim();
    let input: unknown = value;
    if (!/^https?:\/\//i.test(value)) {
      try {
        const mapped = parseMiProductResponse(JSON.parse(value));
        if (!mapped.ok) {
          setError(catalogError(t, mapped.error));
          return;
        }
        input = mapped.data;
      } catch {
        setError(t("catalog.invalidJson"));
        return;
      }
    }
    start(async () => {
      try {
        const result = await previewCatalogDraft(input);
        if (!result.ok) {
          setError(catalogError(t, result.error));
          return;
        }
        setRaw("");
        setDraft(result.data);
      } catch {
        setError(t("catalog.importFailed"));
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
            {t("catalog.importMissing")}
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
              translations: draft.translations,
              attributeTranslations: draft.attributeTranslations,
              variantMedia: draft.variantMedia,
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
                translations: v.translations,
                attributes: v.attributes,
                price: v.price,
                originalPrice: v.originalPrice,
                costPrice: null,
                stocks: 0,
                limits: v.limits,
                pictureUrl: v.pictureUrl || draft.pictureUrl,
                gallery: v.gallery ?? [],
                mediaOverride: v.mediaOverride,
              })),
            },
          }}
        />
      </>
    );
  }
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">{t("catalog.importProduct")}</h1>
      <p className="mt-2 text-sm text-neutral-600">{t("catalog.importExplain")}</p>
      <form
        aria-busy={loading || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
        className="mt-6 space-y-4"
      >
        <label className="block text-sm font-medium">
          {t("catalog.rawJson")}
          <FormTextarea
            rows={raw.trimStart().startsWith("{") ? 12 : 3}
            className="mt-2 block w-full rounded-lg border border-neutral-300 px-3 py-2.5 font-mono text-xs focus:border-primary"
            placeholder="https://www.mi.com/shop/buy/detail?product_id=25526"
            value={raw}
            disabled={loading || pending}
            onChange={(event) => {
              setRaw(event.target.value);
              setError("");
            }}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="cursor-pointer rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50 focus-within:ring-2">
            {t("catalog.chooseJson")}
            <input
              type="file"
              accept=".json,.txt,application/json,text/plain"
              className="sr-only"
              disabled={loading || pending}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > 8 * 1024 * 1024) {
                  setError(t("catalog.fileLimit"));
                  return;
                }
                try {
                  const text = await file.text();
                  load(text);
                } catch {
                  setError(t("catalog.readFileFailed"));
                }
              }}
            />
          </label>
          <Button type="submit" disabled={loading} loading={pending} className="w-auto px-5">
            {t("catalog.parseReview")}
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
