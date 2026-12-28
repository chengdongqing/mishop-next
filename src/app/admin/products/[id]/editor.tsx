"use client";
import { FormInput, FormTextarea } from "@/components/ui/form-fields";
import AdminCategoryCascader from "@/components/admin/admin-category-cascader";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";
import {
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import MediaUpload from "@/components/admin/media-upload";
import PresentationEditor from "./presentation-editor";
import ProductThumbnail from "../thumbnail";
import Link from "next/link";
import { Button } from "antd";
import { PlusIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import Checkbox from "@/components/ui/checkbox";
import type { getEditor } from "@/modules/admin/editor";
import { validateCatalog } from "@/modules/products/maintenance";
import { importCatalogDraft, updateCatalog } from "../../actions";
import PublicationButton from "../../publication-button";
import styles from "./editor.module.css";

type Existing = Awaited<ReturnType<typeof getEditor>>;
type Snapshot = Existing["snapshot"];
export type ImportModel = Pick<Existing, "categories" | "labels"> & {
  source: string;
  canEdit: true;
  canPublish: false;
  snapshot: Omit<Snapshot, "id" | "variants"> & {
    id?: never;
    variants: (Omit<Snapshot["variants"][number], "id" | "attributeRevision"> & { id?: never })[];
  };
  onCreated: (id: number) => void;
};
type Model = Existing | ImportModel;
import VariantRow, { type Row } from "./variant-row";
import toast from "@/components/ui/toast";
function initialRows(model: Model): Row[] {
  return model.snapshot.variants.map((v, index) => ({
    key: v.id === undefined ? "import-" + index : String(v.id),
    pictureUrl: v.pictureUrl,
    gallery: v.gallery ?? [],
    id: v.id,
    name: v.name,
    values: v.attributes.map((a) => a.value),
    price: v.price,
    originalPrice: v.originalPrice ?? "",
    costPrice: v.costPrice ?? "",
    stocks: String(v.stocks),
    limits: v.limits?.toString() ?? "",
  }));
}
export default function Editor({ model, audit }: { model: Model; audit?: ReactNode }) {
  const t = useAdminT();
  const { snapshot: item, canEdit, canPublish, categories, labels } = model;
  const importing = "source" in model;
  const editable = canEdit;
  const structureEditable = editable && !item.enabled;
  const saveBar = useRef<HTMLDivElement>(null);
  const saveSpace = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = saveBar.current,
      space = saveSpace.current;
    if (!bar || !space) return;
    const resize = () => {
      space.style.blockSize = `${bar.offsetHeight + 12}px`;
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [editable]);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(importing);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [category, setCategory] = useState(item.categoryId);
  const [axes, setAxes] = useState(item.variants[0]?.attributes.map((a) => a.name) ?? [""]);
  const [photo, setPhoto] = useState(item.pictureUrl ?? "");
  const [presentation, setPresentation] = useState({
    mode: item.detailMode,
    template: item.detailTemplate ?? "",
    tabs: item.staticDetails ?? [],
  });
  const [rows, setRows] = useState(() => initialRows(model));
  const options = labels.filter((label) => label.categoryId === category);
  function changed() {
    setDirty(true);
    setError("");
    setSaved(false);
  }
  function add() {
    changed();
    setRows([
      ...rows,
      {
        key: crypto.randomUUID(),
        pictureUrl: "",
        gallery: [],
        name: "",
        values: axes.map(() => ""),
        price: "",
        originalPrice: "",
        costPrice: "",
        stocks: importing ? "0" : "",
        limits: "",
      },
    ]);
  }
  function update(key: string, patch: Partial<Row>) {
    changed();
    setRows((old) => old.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.currentTarget.querySelector("[data-media-uploading=true]")) {
      setError(t("catalog.waitUpload"));
      return;
    }
    if (pending || !editable || !dirty) return;
    const form = new FormData(event.currentTarget);
    const input = {
      name: form.get("name"),
      description: form.get("description") || null,
      slug: form.get("slug") || null,
      pictureUrl: photo,
      detailMode: presentation.mode,
      detailTemplate: presentation.template || null,
      staticDetails: presentation.tabs.length ? presentation.tabs : null,
      categoryId: category,
      variants: rows.map((row) => ({
        id: row.id,
        pictureUrl: row.pictureUrl,
        gallery: row.gallery,
        name: row.name,
        price: row.price,
        originalPrice: row.originalPrice || null,
        costPrice: row.costPrice || null,
        stocks: row.stocks === "" ? null : Number(row.stocks),
        limits: row.limits ? Number(row.limits) : null,
        attributes: axes.map((name, i) => ({ name, value: row.values[i] })),
      })),
    };
    const parsed = validateCatalog(input);
    if (!parsed.ok) {
      setError(catalogError(t, parsed.error));
      return;
    }
    start(async () => {
      try {
        const labelIds = form.getAll("label").map(Number);
        if (importing) {
          const saved = await importCatalogDraft({
            ...parsed.data,
            source: model.source,
            labelIds,
          });
          if (!saved.ok) {
            setError(catalogError(t, saved.error));
            return;
          }
          setDirty(false);
          model.onCreated(saved.data);
          return;
        }
        const result = await updateCatalog(model.snapshot.id, model.version, parsed.data, labelIds);
        if (!result.ok) {
          setError(catalogError(t, result.error));
          return;
        }
        setDirty(false);
        toast.success(t(item.enabled ? "catalog.savedPublished" : "catalog.savedUnpublished"));
        setSaved(true);
      } catch {
        setError(t("catalog.saveUnconfirmed"));
      }
    });
  }
  return (
    <form className={styles.editor} onSubmit={submit} onChange={changed}>
      <header className="mb-[24px]">
        <div className="flex flex-wrap items-center justify-between gap-x-[20px] gap-y-[12px] [&>h1]:min-w-0">
          <h1 className="text-2xl font-semibold">{t("catalog.productDetails")}</h1>
          <div
            className="ms-auto flex max-w-full flex-[0_0_auto] flex-wrap items-center gap-x-[16px] gap-y-[10px] [&>*]:shrink-0 [&_a]:whitespace-nowrap [&_button]:whitespace-nowrap"
            data-product-header-actions
          >
            {item.enabled && (
              <Link
                href={`/products/${item.id}/buy`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {t("catalog.viewStore")}
              </Link>
            )}
            {canPublish && (item.enabled || !dirty) && (
              <PublicationButton
                id={model.snapshot.id}
                name={item.name}
                enabled={item.enabled}
                version={model.version}
                disabled={dirty || pending}
                disabledReason={dirty ? t("catalog.saveBeforeUnpublish") : undefined}
              />
            )}
          </div>
        </div>
        <p
          className="mt-[6px] mb-0 wrap-anywhere text-[13px] leading-[1.6] text-[var(--admin-muted,#737373)]"
          data-product-header-note
        >
          {importing
            ? t("catalog.importReview")
            : item.enabled
              ? t("catalog.publishedNote")
              : t("catalog.unpublishedNote")}
          {!canEdit && t("catalog.readonly")}
        </p>
        {audit}
      </header>
      <fieldset className="min-w-0" disabled={!editable || pending}>
        <section className="flex flex-col items-start gap-4 sm:flex-row sm:gap-8">
          <ProductThumbnail src={photo} />
          <div className="grid w-full min-w-0 flex-1 gap-4 sm:grid-cols-2">
            <label>
              {t("catalog.productName")}
              <FormInput name="name" required maxLength={100} defaultValue={item.name} />
            </label>
            <label>
              {t("catalog.category")}
              <AdminCategoryCascader
                categories={categories}
                className="mt-1.5 w-full"
                label={t("catalog.category")}
                value={category}
                required
                disabled={!structureEditable || pending}
                placeholder={t("catalog.chooseLocalCategory")}
                onChange={(value) => {
                  setCategory(value ?? 0);
                  changed();
                }}
              />
            </label>
            <div className="flex flex-col gap-2">
              <label>
                {t("catalog.mainImageAddress")}
                <FormInput
                  name="pictureUrl"
                  maxLength={200}
                  value={photo}
                  onChange={(e) => setPhoto(e.target.value)}
                  placeholder={t("catalog.imageUrl")}
                />
              </label>
              <MediaUpload
                scope="product"
                onUploaded={(url) => {
                  setPhoto(url);
                  changed();
                }}
              />
            </div>
            <label>
              {t("catalog.slug")}
              <FormInput
                name="slug"
                maxLength={100}
                defaultValue={item.slug ?? ""}
                readOnly={!structureEditable}
                placeholder={t("catalog.slugExamplePhone")}
              />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              {t("catalog.tags")}
              {options.map((l) => (
                <Checkbox
                  key={l.id}
                  name="label"
                  value={String(l.id)}
                  defaultChecked={item.labelIds.includes(l.id)}
                  disabled={!editable || pending}
                >
                  {l.name}
                </Checkbox>
              ))}
              {!options.length && <span className="text-neutral-500">{t("catalog.noTags")}</span>}
              {category !== item.categoryId && (
                <span className="text-amber-800">{t("catalog.replaceTags")}</span>
              )}
            </div>
            <label className="sm:col-span-2">
              {t("catalog.productDescField")}
              <FormTextarea
                name="description"
                maxLength={4000}
                rows={2}
                defaultValue={item.description ?? ""}
              />
            </label>
          </div>
        </section>
        <PresentationEditor
          disabled={!editable || pending}
          staticOnly={importing}
          {...presentation}
          onChange={(next) => {
            setPresentation(next);
            changed();
          }}
        />
        <section>
          <h2 className="text-lg font-semibold">
            {t("catalog.variantsCount", { n: rows.length })}
          </h2>
          <p className="my-3 text-neutral-600">
            {importing ? t("catalog.reviewVariants") : t("catalog.variantsNote")}
          </p>
          {structureEditable && (
            <div className="mb-5 flex flex-wrap items-end gap-3">
              {axes.map((axis, i) => (
                <label key={i}>
                  {t("catalog.attributeN", { n: i + 1 })}
                  <FormInput
                    placeholder={t("catalog.colorExample")}
                    maxLength={32}
                    value={axis}
                    required={!!rows.length}
                    onChange={(e) => setAxes(axes.with(i, e.target.value))}
                  />
                </label>
              ))}
              {axes.length < 12 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setAxes([...axes, ""]);
                    setRows(rows.map((r) => ({ ...r, values: [...r.values, ""] })));
                  }}
                >
                  {t("catalog.addAttribute")}
                </button>
              )}
              {axes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setAxes(axes.slice(0, -1));
                    setRows(rows.map((r) => ({ ...r, values: r.values.slice(0, -1) })));
                  }}
                >
                  {t("catalog.removeLast")}
                </button>
              )}
            </div>
          )}
          {rows.map((r, index) => (
            <VariantRow
              key={r.key}
              importing={importing}
              structureEditable={structureEditable}
              r={r}
              axes={axes}
              index={index}
              update={update}
              remove={() => {
                changed();
                setRows(rows.filter((row) => row.key !== r.key));
              }}
            />
          ))}
          {!rows.length && <p className="my-5 text-amber-800">{t("catalog.noVariants")}</p>}
          {structureEditable && (
            <AdminAntdProvider>
              <Button
                size="large"
                htmlType="button"
                icon={<PlusIcon className="size-4" aria-hidden="true" />}
                onClick={add}
                disabled={pending}
              >
                {t("catalog.addVariant")}
              </Button>
            </AdminAntdProvider>
          )}
        </section>
      </fieldset>
      {editable && (
        <>
          <div ref={saveSpace} className="h-[80px]" aria-hidden="true" />
          <div
            ref={saveBar}
            className={`${styles.saveBar} z-20 flex items-center justify-between gap-[16px] rounded-t-[12px] border border-b-0 border-[var(--admin-border,#e5e5e5)] bg-[var(--admin-surface,#fff)] px-[24px] pt-[16px] pb-[max(16px,env(safe-area-inset-bottom))] text-[var(--admin-editor-ink,#262626)] shadow-[0_-4px_18px_rgb(0_0_0/6%)] [&>p]:m-0 [&>p]:min-w-0 [&>p]:wrap-anywhere [&>button]:shrink-0 [@media(max-width:760px)]:px-[16px] [@media(max-width:480px)]:flex-col [@media(max-width:480px)]:items-stretch [@media(max-width:480px)]:gap-[8px]`}
            data-product-save-bar
          >
            {error ? (
              <p role="alert" className="text-red-800">
                {error}
              </p>
            ) : (
              <p role="status">
                {dirty ? t("catalog.unsaved") : saved ? t("catalog.saved") : t("catalog.priceNote")}
              </p>
            )}
            <AdminAntdProvider>
              <Button
                size="large"
                type="primary"
                htmlType="submit"
                disabled={!dirty}
                loading={pending}
              >
                {importing ? t("catalog.saveDraft") : t("catalog.saveProduct")}
              </Button>
            </AdminAntdProvider>
          </div>
        </>
      )}
    </form>
  );
}
