"use client";
import styles from "../[id]/editor.module.css";
import { FormInput } from "@/components/ui/form-fields";
import RequiredMark, { LocalizedRequiredMark } from "@/components/admin/required-mark";
import LocalizedTextInput, {
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import type { Locale } from "@/types/common";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
} from "@/i18n/localized-content";
import type { ProductTranslations } from "@/types/product";
import AdminCategoryCascader from "@/components/admin/admin-category-cascader";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button, { ButtonLink } from "@/components/ui/button";
import { createCatalogDraft } from "../../actions";
import ProductThumbnail from "../thumbnail";
import MediaUpload from "@/components/admin/media-upload";

export default function NewProductForm({
  loading = false,
  categories,
}: {
  loading?: boolean;
  categories: { id: number; name: string; parentId: number }[];
}) {
  const t = useAdminT();
  const [contentLocale, setContentLocale] = useState<Locale>("zh-CN");
  const router = useRouter();
  const [photo, setPhoto] = useState(""),
    [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [translations, setTranslations] = useState<ProductTranslations>({});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createCatalogDraft({
          name,
          translations,
          categoryId: Number(data.get("category")),
          slug: data.get("slug") || null,
          pictureUrl: data.get("pictureUrl"),
          description: description || null,
        });
        if (!result.ok) {
          setError(catalogError(t, result.error));
          return;
        }
        router.push("/admin/products/" + result.data);
      } catch {
        setError(t("catalog.creationUnconfirmed"));
      }
    });
  }
  return (
    <LocalizedEditingLanguageContext.Provider
      value={{ locale: contentLocale, setLocale: setContentLocale }}
    >
      <form aria-busy={loading || undefined} onSubmit={submit} className={styles.editor}>
        <fieldset disabled={loading || pending} className="min-w-0">
          <section className="flex flex-col items-start gap-4 sm:flex-row sm:gap-8">
            <ProductThumbnail src={photo} />
            <div className="grid w-full min-w-0 flex-1 gap-4 sm:grid-cols-2">
              <label>
                {t("catalog.productName")}
                <LocalizedRequiredMark />
                <LocalizedTextInput
                  pageLanguage
                  name="name"
                  label={t("catalog.productName")}
                  value={name}
                  maxLength={100}
                  translationMaxLength={200}
                  required
                  disabled={loading || pending}
                  placeholder={t("catalog.productNamePlaceholder")}
                  translations={getLocalizedFieldTranslations(translations, "name")}
                  onChange={(value, localized) => {
                    setName(value);
                    setTranslations((old) => setLocalizedFieldTranslations(old, "name", localized));
                  }}
                />
              </label>
              <label>
                {t("catalog.categoryRequired")}
                <RequiredMark />
                <AdminCategoryCascader
                  categories={categories}
                  className="mt-1.5 w-full"
                  name="category"
                  label={t("catalog.categoryRequired")}
                  required
                  disabled={loading || pending}
                  placeholder={t("catalog.chooseLocalCategory")}
                />
              </label>
              <div className="flex flex-col gap-2">
                <label>
                  {t("catalog.productImageOptional")}
                  <FormInput
                    name="pictureUrl"
                    value={photo}
                    onChange={(e) => setPhoto(e.target.value)}
                    maxLength={200}
                    placeholder={t("catalog.imageUrl")}
                  />
                </label>
                <div>
                  <MediaUpload
                    scope="product"
                    onUploaded={setPhoto}
                    disabled={loading || pending}
                  />
                </div>
              </div>
              <label>
                {t("catalog.slug")}
                <FormInput
                  name="slug"
                  maxLength={100}

                  placeholder={t("catalog.slugExamplePhone")}
                />
              </label>
              <label className="sm:col-span-2">
                {t("catalog.descriptionOptional")}
                <LocalizedTextInput
                  multiline
                  name="description"
                  label={t("catalog.descriptionOptional")}
                  rows={2}
                  maxLength={4000}
                  translationMaxLength={8000}
                  value={description}
                  disabled={loading || pending}
                  placeholder={t("catalog.sellingPoints")}
                  translations={getLocalizedFieldTranslations(translations, "description")}
                  onChange={(value, localized) => {
                    setDescription(value);
                    setTranslations((old) =>
                      setLocalizedFieldTranslations(old, "description", localized),
                    );
                  }}
                />
              </label>
            </div>
          </section>
        </fieldset>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <ButtonLink href="/admin/products" gray outlined className="w-auto rounded-lg px-4">
            {t("common.cancel")}
          </ButtonLink>
          <Button
            type="submit"
            loading={pending}
            disabled={!categories.length}
            className="w-auto rounded-lg px-5"
          >
            {t("catalog.createDraft")}
          </Button>
        </div>
      </form>
    </LocalizedEditingLanguageContext.Provider>
  );
}
