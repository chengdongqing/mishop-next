"use client";
import { FormInput, FormTextarea } from "@/components/ui/form-fields";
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
  const router = useRouter();
  const [photo, setPhoto] = useState(""),
    [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const control =
    "mt-1 block w-full rounded-lg border border-neutral-300 p-3 text-sm outline-none focus:border-primary";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createCatalogDraft({
          name: data.get("name"),
          categoryId: Number(data.get("category")),
          slug: data.get("slug") || null,
          pictureUrl: data.get("pictureUrl"),
          description: data.get("description") || null,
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
    <form
      aria-busy={loading || undefined}
      onSubmit={submit}
      className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
    >
      <fieldset disabled={loading || pending} className="grid min-w-0 sm:grid-cols-2 gap-5 text-sm">
        <label>
          {t("catalog.productName")}
          <FormInput
            name="name"
            className={control}
            maxLength={100}
            required
            placeholder={t("catalog.productNamePlaceholder")}
          />
        </label>
        <label>
          {t("catalog.categoryRequired")}
          <AdminCategoryCascader
            categories={categories}
            className="mt-1 w-full"
            name="category"
            label={t("catalog.categoryRequired")}
            required
            disabled={loading || pending}
            placeholder={t("catalog.chooseCategory")}
          />
        </label>
        <label>
          {t("catalog.slug")}
          <FormInput
            name="slug"
            maxLength={100}
            className={control}
            placeholder={t("catalog.slugExample")}
          />
        </label>
        <div>
          <label>
            {t("catalog.productImageOptional")}
            <span className="mt-1 flex items-center gap-3">
              <ProductThumbnail key={photo} src={photo} />
              <FormInput
                name="pictureUrl"
                className={control + " mt-0"}
                value={photo}
                onChange={(e) => setPhoto(e.target.value)}
                maxLength={200}
                placeholder={t("catalog.imagePath")}
              />
            </span>
          </label>
          <div className="mt-2">
            <MediaUpload scope="product" onUploaded={setPhoto} disabled={loading || pending} />
          </div>
        </div>
        <label className="sm:col-span-2">
          {t("catalog.descriptionOptional")}
          <FormTextarea
            name="description"
            rows={4}
            maxLength={4000}
            className={control}
            placeholder={t("catalog.sellingPoints")}
          />
        </label>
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
  );
}
